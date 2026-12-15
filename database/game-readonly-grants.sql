-- Run once in MySQL 8 as a database administrator, only if this account is new.
-- MySQL returns a generated password. Keep it private and put it in AC_DB_PASSWORD.
-- This script does not alter the structure or rows of any AzerothCore database.
CREATE USER 'homeview_game_ro'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT (guid, name, race, `class`, level, online, deleteDate)
 ON acore_characters.characters TO 'homeview_game_ro'@'localhost';
GRANT SELECT (guid, bag, slot, item)
 ON acore_characters.character_inventory TO 'homeview_game_ro'@'localhost';
GRANT SELECT (guid, itemEntry, owner_guid)
 ON acore_characters.item_instance TO 'homeview_game_ro'@'localhost';
GRANT SELECT (guid, achievement, `date`)
 ON acore_characters.character_achievement TO 'homeview_game_ro'@'localhost';
GRANT SELECT (entry, name, ItemLevel)
 ON acore_world.item_template TO 'homeview_game_ro'@'localhost';
GRANT SELECT (realmid, starttime, uptime)
 ON acore_auth.uptime TO 'homeview_game_ro'@'localhost';
