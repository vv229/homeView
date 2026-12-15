-- Run as a MySQL administrator after the game and shop read-only grants.
-- Use the same read-only MySQL account the website has in AC_DB_USER.
GRANT SELECT (
  Quality, Flags, FlagsExtra, subclass, InventoryType, ItemLevel, RequiredLevel,
  AllowableRace, AllowableClass, bonding, description, ScalingStatDistribution, armor, block, delay,
  dmg_min1, dmg_max1, dmg_type1, dmg_min2, dmg_max2, dmg_type2,
  stat_type1, stat_value1, stat_type2, stat_value2, stat_type3, stat_value3, stat_type4, stat_value4,
  stat_type5, stat_value5, stat_type6, stat_value6, stat_type7, stat_value7, stat_type8, stat_value8,
  stat_type9, stat_value9, stat_type10, stat_value10,
  spellid_1, spelltrigger_1, spellid_2, spelltrigger_2, spellid_3, spelltrigger_3, spellid_4, spelltrigger_4, spellid_5, spelltrigger_5
) ON acore_world.item_template TO 'homeview_game_ro'@'localhost';

-- Optional Chinese name and flavor text:
-- GRANT SELECT (ID, locale, Name, Description) ON acore_world.item_template_locale TO 'homeview_game_ro'@'localhost';
