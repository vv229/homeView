export type GameItemTooltip = {
  name:string; quality:number; itemId:number; description:string; binding:string; kind:string; slot:string;
  itemLevel:number; requiredLevel:number; armor:number; block:number; scaling:boolean; unique:boolean;
  races:string[]; classes:string[]; damage:{range:string;school:string}[]; speed:number;
  stats:{label:string;value:number}[]; effects:{id:number;label:string}[]
}
