-- Optional supplement for the existing dedicated HomeView game reader.
-- Also requires the account columns already listed in shop-readonly-grants.sql.
-- Allows the portal to exclude accounts with any GM access, but not to modify games.
GRANT SELECT (id, gmlevel) ON acore_auth.account_access TO 'homeview_game_ro'@'localhost';
