-- Optional supplement for the existing homeview_game_ro account.
-- Run as a MySQL administrator; exposes account ID, name and creation time only.
GRANT SELECT (id, username, joindate) ON acore_auth.account TO 'homeview_game_ro'@'localhost';
GRANT SELECT (`account`) ON acore_characters.characters TO 'homeview_game_ro'@'localhost';
GRANT SELECT (stackable, displayid, `class`) ON acore_world.item_template TO 'homeview_game_ro'@'localhost';

-- Optional, when the localized item table exists and you want Chinese-name search:
-- GRANT SELECT (ID, locale, Name) ON acore_world.item_template_locale TO 'homeview_game_ro'@'localhost';
