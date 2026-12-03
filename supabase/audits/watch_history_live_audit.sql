-- Read-only catalog checks for the Watch History migration.
-- Each statement returns metadata only; no application rows are read.

-- QUERY 1: Relation presence
SELECT
  to_regclass('public.watch_history') IS NOT NULL AS relation_exists,
  EXISTS (
    SELECT 1
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename = 'watch_history'
  ) AS ordinary_table_exists;

-- QUERY 2: Columns and data types
SELECT
  ordinal_position,
  column_name,
  data_type,
  udt_schema,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'watch_history'
ORDER BY ordinal_position;

-- QUERY 3: Constraints, key columns, and referenced columns
SELECT
  constraint_row.conname AS constraint_name,
  CASE constraint_row.contype
    WHEN 'p' THEN 'PRIMARY KEY'
    WHEN 'f' THEN 'FOREIGN KEY'
    WHEN 'u' THEN 'UNIQUE'
    WHEN 'c' THEN 'CHECK'
    WHEN 'x' THEN 'EXCLUSION'
    ELSE constraint_row.contype::text
  END AS constraint_type,
  ARRAY(
    SELECT local_column.attname
    FROM unnest(constraint_row.conkey) WITH ORDINALITY AS key_column(attnum, position)
    JOIN pg_attribute AS local_column
      ON local_column.attrelid = constraint_row.conrelid
     AND local_column.attnum = key_column.attnum
    ORDER BY key_column.position
  ) AS local_columns,
  CASE
    WHEN constraint_row.confrelid = 0 THEN NULL
    ELSE format('%I.%I', referenced_schema.nspname, referenced_table.relname)
  END AS referenced_relation,
  CASE
    WHEN constraint_row.confkey IS NULL THEN NULL
    ELSE ARRAY(
      SELECT referenced_column.attname
      FROM unnest(constraint_row.confkey) WITH ORDINALITY AS key_column(attnum, position)
      JOIN pg_attribute AS referenced_column
        ON referenced_column.attrelid = constraint_row.confrelid
       AND referenced_column.attnum = key_column.attnum
      ORDER BY key_column.position
    )
  END AS referenced_columns,
  pg_get_constraintdef(constraint_row.oid, true) AS constraint_definition,
  constraint_row.convalidated AS is_validated
FROM pg_constraint AS constraint_row
JOIN pg_class AS watched_table
  ON watched_table.oid = constraint_row.conrelid
JOIN pg_namespace AS watched_schema
  ON watched_schema.oid = watched_table.relnamespace
LEFT JOIN pg_class AS referenced_table
  ON referenced_table.oid = constraint_row.confrelid
LEFT JOIN pg_namespace AS referenced_schema
  ON referenced_schema.oid = referenced_table.relnamespace
WHERE watched_schema.nspname = 'public'
  AND watched_table.relname = 'watch_history'
ORDER BY constraint_row.contype, constraint_row.conname;

-- QUERY 4: Every row-level security policy on the table
SELECT
  policyname,
  permissive,
  roles,
  cmd AS policy_command,
  qual AS using_expression,
  with_check AS check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'watch_history'
ORDER BY policyname;

-- QUERY 5: Row-level security flags
SELECT
  to_regclass('public.watch_history') IS NOT NULL AS relation_exists,
  watched_table.relrowsecurity AS rls_enabled,
  watched_table.relforcerowsecurity AS rls_forced
FROM (SELECT to_regclass('public.watch_history')::oid AS relation_oid) AS target
LEFT JOIN pg_class AS watched_table
  ON watched_table.oid = target.relation_oid;

-- QUERY 6: Every trigger attached to the table, including internal triggers
SELECT
  trigger_row.tgname AS trigger_name,
  trigger_row.tgenabled AS enabled_state,
  trigger_row.tgisinternal AS is_internal,
  function_schema.nspname AS function_schema,
  trigger_function.proname AS function_name,
  pg_get_triggerdef(trigger_row.oid, true) AS trigger_definition
FROM pg_trigger AS trigger_row
JOIN pg_class AS watched_table
  ON watched_table.oid = trigger_row.tgrelid
JOIN pg_namespace AS watched_schema
  ON watched_schema.oid = watched_table.relnamespace
JOIN pg_proc AS trigger_function
  ON trigger_function.oid = trigger_row.tgfoid
JOIN pg_namespace AS function_schema
  ON function_schema.oid = trigger_function.pronamespace
WHERE watched_schema.nspname = 'public'
  AND watched_table.relname = 'watch_history'
ORDER BY trigger_row.tgname;

-- QUERY 7: Direct table privileges visible for the named Supabase roles
SELECT
  requested_roles.role_name AS grantee,
  visible_grants.privilege_type,
  visible_grants.is_grantable
FROM (VALUES ('anon'::text), ('authenticated'::text), ('PUBLIC'::text))
  AS requested_roles(role_name)
LEFT JOIN (
  SELECT grantee, privilege_type, is_grantable
  FROM information_schema.role_table_grants
  WHERE table_schema = 'public'
    AND table_name = 'watch_history'
  UNION
  SELECT grantee, privilege_type, is_grantable
  FROM information_schema.table_privileges
  WHERE table_schema = 'public'
    AND table_name = 'watch_history'
    AND grantee = 'PUBLIC'
) AS visible_grants
  ON visible_grants.grantee = requested_roles.role_name
ORDER BY requested_roles.role_name, visible_grants.privilege_type;

-- QUERY 8: Required timestamp function presence and signature
SELECT
  target_function.function_oid IS NOT NULL AS function_exists,
  function_row.oid::regprocedure::text AS function_signature,
  return_type.typname AS return_type,
  function_language.lanname AS language,
  function_row.prosecdef AS is_security_definer
FROM (
  SELECT to_regprocedure('public.update_updated_at()')::oid AS function_oid
) AS target_function
LEFT JOIN pg_proc AS function_row
  ON function_row.oid = target_function.function_oid
LEFT JOIN pg_type AS return_type
  ON return_type.oid = function_row.prorettype
LEFT JOIN pg_language AS function_language
  ON function_language.oid = function_row.prolang;
