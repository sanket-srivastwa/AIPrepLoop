ALTER TABLE public.interviews DROP CONSTRAINT interviews_user_id_fkey;
ALTER TABLE public.interviews ADD CONSTRAINT interviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.nudge_logs DROP CONSTRAINT nudge_logs_user_id_fkey;
ALTER TABLE public.nudge_logs ADD CONSTRAINT nudge_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;