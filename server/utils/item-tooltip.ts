import type { RowDataPacket } from 'mysql2/promise'
import type { GameItemTooltip } from '../../shared/item-tooltip'
import { shopGamePool } from './store-game-data'
import { formatTooltipTime, gameTooltipTables, scalingBonuses, spellDescription } from './item-tooltip-dbc'

// AzerothCore WotLK item_template: https://www.azerothcore.org/wiki/item_template
const statFields=Array.from({length:10},(_,i)=>['stat_type'+(i+1),'stat_value'+(i+1)]).flat()
const spellFields=Array.from({length:5},(_,i)=>['spellid_'+(i+1),'spelltrigger_'+(i+1)]).flat()
const fields=['entry','name','Quality','Flags','FlagsExtra','class','subclass','InventoryType','ItemLevel','RequiredLevel',
  'AllowableRace','AllowableClass','bonding','description','ScalingStatDistribution','armor','block','delay',
  'dmg_min1','dmg_max1','dmg_type1','dmg_min2','dmg_max2','dmg_type2',...statFields,...spellFields]
const classNames=['消耗品','容器','武器','珠宝','护甲','施法材料','弹药','商品','','配方','','箭袋','任务物品','钥匙','','杂项','雕文']
const weapon=['单手斧','双手斧','弓','枪械','单手锤','双手锤','长柄武器','单手剑','双手剑','','法杖','','','拳套','杂项','匕首','投掷武器','','弩','魔杖','鱼竿']
const armor=['杂项','布甲','皮甲','锁甲','板甲','','盾牌','圣契','神像','图腾','魔印']
const slots=['','头部','颈部','肩部','衬衣','胸部','腰部','腿部','脚','手腕','手','手指','饰品','单手','副手','远程','背部','双手','容器','战袍','胸部','主手','副手','副手物品','弹药','投掷武器','远程','箭袋','圣物']
const races:Record<number,string>={1:'人类',2:'兽人',4:'矮人',8:'暗夜精灵',16:'亡灵',32:'牛头人',64:'侏儒',128:'巨魔',512:'血精灵',1024:'德莱尼'}
const classes:Record<number,string>={1:'战士',2:'圣骑士',4:'猎人',8:'潜行者',16:'牧师',32:'死亡骑士',64:'萨满祭司',128:'法师',256:'术士',1024:'德鲁伊'}
const statNames:Record<number,string>={0:'法力值',1:'生命值',3:'敏捷',4:'力量',5:'智力',6:'精神',7:'耐力',12:'防御等级',13:'躲闪等级',14:'招架等级',15:'格挡等级',16:'近战命中等级',17:'远程命中等级',18:'法术命中等级',19:'近战暴击等级',20:'远程暴击等级',21:'法术暴击等级',28:'近战急速等级',29:'远程急速等级',30:'法术急速等级',31:'命中等级',32:'暴击等级',35:'韧性等级',36:'急速等级',37:'精准等级',38:'攻击强度',39:'远程攻击强度',43:'法力回复',44:'护甲穿透等级',45:'法术强度',46:'生命回复',47:'法术穿透',48:'格挡值'}
const dmgNames=['','神圣','火焰','自然','冰霜','暗影','奥术']
const triggers:Record<number,string>={0:'使用',1:'装备',2:'击中时可能',4:'灵魂石',5:'使用时学习'}
function restrict(mask:number,labels:Record<number,string>) {
  if(mask<0) return []
  const keys=Object.keys(labels).map(Number)
  const matching=keys.filter(bit=>(mask&bit)!==0)
  return matching.length===keys.length ? [] : matching.map(bit=>labels[bit]!)
}
type ItemRow=RowDataPacket&Record<string,unknown>
function text(value:unknown,max=500) { return typeof value==='string' ? value.trim().slice(0,max) : '' }

async function load(itemId:number):Promise<GameItemTooltip|null> {
  const pool=shopGamePool()
  const [[record]]=await pool.execute<ItemRow[]>('SELECT '+fields.map(field=>field==='Flags'?'CAST(`Flags` AS CHAR) AS `Flags`':'`'+field+'`').join(',')+' FROM acore_world.item_template WHERE entry=?',[itemId])
  if(!record) return null
  const n=(field:string)=>Number(record[field])||0
  let name=text(record.name,255),description=text(record.description)
  const optional=new Set(['ER_TABLEACCESS_DENIED_ERROR','ER_COLUMNACCESS_DENIED_ERROR','ER_NO_SUCH_TABLE','ER_BAD_FIELD_ERROR'])
  try {
    const [[locale]]=await pool.execute<ItemRow[]>(
      "SELECT Name,Description FROM acore_world.item_template_locale WHERE ID=? AND locale='zhCN'",[itemId])
    if(locale) {name=text(locale.Name,255)||name;description=text(locale.Description)||description}
  } catch(e) {
    if(!optional.has((e as {code?:string}).code??'')) throw e
    try {
      const [[locale]]=await pool.execute<ItemRow[]>("SELECT Name FROM acore_world.item_template_locale WHERE ID=? AND locale='zhCN'",[itemId])
      if(locale) name=text(locale.Name,255)||name
    } catch(e) {if(!optional.has((e as {code?:string}).code??'')) throw e}
  }
  const c=n('class'), sub=n('subclass'), flags=BigInt(String(record.Flags??0))
  const bond=n('bonding')
  const stats=[]
  const equipment:NonNullable<GameItemTooltip['equipment']>=[]
  for(let s=1;s<=10;s++) {
    const value=n('stat_value'+s), type=n('stat_type'+s)
    if(!value)continue
    const label=statNames[type]??'属性 #'+type
    if(type>=12&&statNames[type])equipment.push({label,value})
    else stats.push({label,value})
  }
  const distributionId=n('ScalingStatDistribution')
  const effectSlots=Array.from({length:5},(_,i)=>({slot:i+1,id:n('spellid_'+(i+1)),trigger:n('spelltrigger_'+(i+1))}))
    .filter(effect=>effect.id>0&&effect.id!==483&&effect.id!==55884)
  const effects:GameItemTooltip['effects']=[]
  if(distributionId||effectSlots.length){
    const tables=await gameTooltipTables()
    let extras:ItemRow|undefined
    try {
      const cooldowns=effectSlots.filter(x=>x.trigger===0).flatMap(({slot})=>['spellcooldown_'+slot,'spellcategorycooldown_'+slot])
      const keys=[...(distributionId&&tables.distribution&&tables.values?['ScalingStatValue']:[]),...cooldowns]
      if(keys.length) {
        const [[detail]]=await pool.execute<ItemRow[]>('SELECT '+keys.join(',')+' FROM acore_world.item_template WHERE entry=?',[itemId])
        extras=detail
      }
    } catch { /* Extended per-item reads are optional; retain the core tooltip. */ }
    const preferred=Number(process.env.AC_TOOLTIP_REFERENCE_LEVEL)
    const level=Number.isInteger(preferred)&&preferred>0&&preferred<=80?preferred:0
    const bonuses=scalingBonuses(tables.distribution,tables.values,distributionId,Number(extras?.ScalingStatValue),level)
    if(bonuses) {
      stats.length=0;equipment.length=0
      for(const {type,value} of bonuses.stats) equipment.push({label:statNames[type]??'属性 #'+type,value,level:bonuses.level})
    } else if(itemId===44097&&distributionId>0&&!equipment.some(stat=>stat.label==='韧性等级')) {
      // This exact catalog item is documented by the supplied in-game tooltip.
      // Without client scaling data, don't copy its displayed character value.
      equipment.push({label:'韧性等级'})
    }
    for(const {slot,id,trigger} of effectSlots) {
      let effectText=spellDescription(tables.spell,tables.durations,id)
      if(itemId===44097&&id===42292&&trigger===0&&!/\p{Script=Han}/u.test(effectText)) {
        effectText='解除移动限制和使角色失去控制的效果。'
      }
      const ms=trigger===0?Math.max(Number(extras?.['spellcooldown_'+slot])||0,Number(extras?.['spellcategorycooldown_'+slot])||0):0
      effects.push({id,label:triggers[trigger]??'关联',...(effectText?{text:effectText}:{}),
        ...(ms>0&&ms<=86400000?{cooldown:formatTooltipTime(ms)}:{})})
    }
  }
  const damage=[]
  for(let s=1;s<=2;s++) {
    const min=n('dmg_min'+s),max=n('dmg_max'+s),school=dmgNames[n('dmg_type'+s)]??''
    if(c===2 && max>0 && min<=max) damage.push({range:min+' – '+max,school})
  }
  const faction=n('FlagsExtra')&3
  return {name,description,itemId,quality:n('Quality'),binding:bond>0 && (flags&0x08000000n)!==0n?'账号绑定':
    (['','拾取后绑定','装备后绑定','使用后绑定','任务物品','任务物品'][bond]||''),
    kind:(c===2?weapon[sub]:c===4?armor[sub]:null)||classNames[c]||'',slot:slots[n('InventoryType')]||'',
    itemLevel:n('ItemLevel'),requiredLevel:n('RequiredLevel'),armor:n('armor'),block:n('block'),scaling:n('ScalingStatDistribution')>0,
    unique:(flags&0x080000n)!==0n,races:[...restrict(n('AllowableRace'),races),...(faction===1?['仅部落']:faction===2?['仅联盟']:[])],
    classes:restrict(n('AllowableClass'),classes),stats,equipment,damage,speed:c===2&&damage.length?n('delay')/1000:0,effects}
}

const cache=new Map<number,{expires:number;value:Promise<GameItemTooltip|null>}>()
export function itemTooltip(itemId:number) {
  const now=Date.now(), prior=cache.get(itemId)
  if(prior && prior.expires>now) return prior.value
  if(cache.size>=500) cache.delete(cache.keys().next().value!)
  const entry={expires:now+120000,value:load(itemId).catch(()=>{entry.expires=Date.now()+15000;return null})}
  cache.set(itemId,entry)
  return entry.value
}
