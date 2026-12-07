-- JWT muddati (Supabase docker/volumes/db/jwt.sql). Birinchi ishga tushishda bir marta.
\set jwt_exp `echo "$JWT_EXP"`

ALTER DATABASE postgres SET "app.settings.jwt_exp" TO :'jwt_exp';
