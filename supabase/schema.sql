*** Begin Patch
*** Update File: supabase/schema.sql
@@
     configuration JSONB NOT NULL DEFAULT '{}'::JSONB,
     status TEXT NOT NULL DEFAULT 'draft'
         CHECK (status IN ('draft', 'active', 'archived')),
+    -- Dashboard-compatible fields retained alongside the original schema names.
+    mode TEXT NOT NULL DEFAULT 'Research',
+    symbol TEXT NOT NULL DEFAULT 'EURUSD',
+    enabled BOOLEAN NOT NULL DEFAULT TRUE,
+    config JSONB NOT NULL DEFAULT '{}'::JSONB,
*** End Patch