-- Run as a MySQL administrator after game-readonly-grants.sql and
-- shop-readonly-grants.sql. This only grants read access to the quality column.
-- If AC_DB_USER is different, substitute the corresponding read-only account.
GRANT SELECT (Quality) ON acore_world.item_template TO 'homeview_game_ro'@'localhost';
