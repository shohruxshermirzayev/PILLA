-- Supabase xizmat rollari parollari (birinchi ishga tushishda, bo'sh bazada bir marta bajariladi).
-- Manba: supabase/supabase docker/volumes/db/roles.sql (Edge Functions roli yo'q: bu to'plamda Functions yo'q).
-- Parol POSTGRES_PASSWORD dan olinadi — faylda sir yo'q.
\set pgpass `echo "$POSTGRES_PASSWORD"`

ALTER USER authenticator WITH PASSWORD :'pgpass';
ALTER USER pgbouncer WITH PASSWORD :'pgpass';
ALTER USER supabase_auth_admin WITH PASSWORD :'pgpass';
ALTER USER supabase_storage_admin WITH PASSWORD :'pgpass';
