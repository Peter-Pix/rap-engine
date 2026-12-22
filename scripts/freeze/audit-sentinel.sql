-- Run PRIVATELY as the exact application role, and again for each import role.
-- No data values or connection strings in output. Never post results to public CI.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '2s';
SELECT current_user AS checked_role, current_database() AS database_name;
SELECT c.relname AS relation,
       has_table_privilege(c.oid, 'SELECT') AS readable,
       has_any_column_privilege(c.oid, 'INSERT') AS can_insert,
       has_any_column_privilege(c.oid, 'UPDATE') AS can_update,
       has_table_privilege(c.oid, 'DELETE') AS can_delete,
       has_table_privilege(c.oid, 'TRUNCATE') AS can_truncate,
       c.relrowsecurity AS uses_row_security,
       pg_get_userbyid(c.relowner) = current_user AS owns_relation
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'sentinel' AND c.relkind IN ('r','p','v','f')
ORDER BY c.relname;
SELECT p.proname, p.prosecdef AS security_definer
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'sentinel' AND has_function_privilege(p.oid, 'EXECUTE')
ORDER BY p.proname;
SELECT event_object_table, trigger_name, event_manipulation
FROM information_schema.triggers WHERE trigger_schema = 'sentinel'
ORDER BY 1,2,3;
ROLLBACK;
