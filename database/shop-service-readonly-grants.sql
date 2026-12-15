-- Existing shop read-only permissions still apply; online is granted by base game setup.
GRANT SELECT (at_login) ON acore_characters.characters TO 'homeview_game_ro'@'localhost';
