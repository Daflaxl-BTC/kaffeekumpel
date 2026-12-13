-- Kaffeekumpel 1.0 · Live-Kaffeerunde: neuer Event-Typ "round"
--
-- Eigene Migrationsdatei, weil Postgres einen neuen Enum-Wert erst NACH dem
-- Commit der Transaktion verwenden kann, in der er angelegt wurde. Diese Datei
-- deshalb zuerst und für sich allein einspielen.
--
-- Additiv und idempotent. Bestehende Zeilen bleiben unberührt.

alter type public.event_type add value if not exists 'round';
