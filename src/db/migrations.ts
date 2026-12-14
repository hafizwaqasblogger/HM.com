/**
 * Idempotent PostgreSQL DDL statements kept in sync with src/db/schema.ts
 * and drizzle/ SQL migrations so both external PostgreSQL and local PGlite
 * initialize cleanly without requiring manual setup.
 */
export const INITIAL_POSTGRES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified_at TIMESTAMPTZ,
  role TEXT NOT NULL DEFAULT 'user',
  preferred_theme TEXT NOT NULL DEFAULT 'system',
  preferred_language TEXT NOT NULL DEFAULT 'English',
  default_analysis_mode TEXT NOT NULL DEFAULT 'strict',
  export_format_default TEXT NOT NULL DEFAULT 'docx',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_tokens_user_id_idx ON auth_tokens(user_id);

CREATE TABLE IF NOT EXISTS user_ai_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'openai',
  model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
  base_url TEXT,
  encrypted_api_key TEXT,
  api_key_last4 TEXT,
  temperature TEXT NOT NULL DEFAULT '0.2',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  primary_keyword TEXT NOT NULL,
  supporting_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_country TEXT NOT NULL DEFAULT 'United States',
  target_language TEXT NOT NULL DEFAULT 'English',
  analysis_mode TEXT NOT NULL DEFAULT 'strict',
  status TEXT NOT NULL DEFAULT 'draft',
  last_analyzed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS projects_user_id_idx ON projects(user_id);

CREATE TABLE IF NOT EXISTS competitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  raw_input TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS competitors_project_id_idx ON competitors(project_id);

CREATE TABLE IF NOT EXISTS headings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  competitor_id UUID REFERENCES competitors(id) ON DELETE SET NULL,
  competitor_name TEXT NOT NULL DEFAULT 'Manual Input',
  original_text TEXT NOT NULL,
  normalized_text TEXT NOT NULL,
  original_level TEXT NOT NULL DEFAULT 'H2',
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS headings_project_id_idx ON headings(project_id);

CREATE TABLE IF NOT EXISTS analysis_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  analysis_mode TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  error_message TEXT,
  summary_stats JSONB,
  missing_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  overlap_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS analysis_runs_project_id_idx ON analysis_runs(project_id);

CREATE TABLE IF NOT EXISTS intent_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  analysis_run_id UUID NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  intent_category TEXT NOT NULL,
  intent_description TEXT NOT NULL,
  primary_recommended_heading TEXT NOT NULL,
  recommended_level TEXT NOT NULL DEFAULT 'H2',
  merge_candidates JSONB NOT NULL DEFAULT '[]'::jsonb,
  reasoning TEXT NOT NULL,
  unique_info_to_preserve JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence INTEGER NOT NULL DEFAULT 75,
  is_unique_group BOOLEAN NOT NULL DEFAULT FALSE,
  order_index INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS intent_groups_project_id_idx ON intent_groups(project_id);

CREATE TABLE IF NOT EXISTS heading_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  analysis_run_id UUID NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
  heading_id UUID NOT NULL REFERENCES headings(id) ON DELETE CASCADE,
  intent_group_id UUID REFERENCES intent_groups(id) ON DELETE SET NULL,
  detected_intent TEXT NOT NULL,
  semantic_similarity INTEGER NOT NULL DEFAULT 0,
  parent_topic TEXT,
  recommended_level TEXT NOT NULL DEFAULT 'H2',
  relationship_type TEXT NOT NULL DEFAULT 'independent_section',
  ai_action TEXT NOT NULL,
  suggested_heading TEXT,
  reasoning TEXT NOT NULL,
  related_heading_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  unique_info_to_retain JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence INTEGER NOT NULL DEFAULT 75,
  user_override_action TEXT,
  user_override_status TEXT NOT NULL DEFAULT 'pending',
  user_override_heading TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS heading_analyses_project_id_idx ON heading_analyses(project_id);

CREATE TABLE IF NOT EXISTS duplicate_pairs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  analysis_run_id UUID NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
  heading_a_id UUID NOT NULL REFERENCES headings(id) ON DELETE CASCADE,
  heading_b_id UUID NOT NULL REFERENCES headings(id) ON DELETE CASCADE,
  duplicate_type TEXT NOT NULL,
  similarity_score INTEGER NOT NULL DEFAULT 0,
  should_merge BOOLEAN NOT NULL DEFAULT FALSE,
  retained_heading_id UUID REFERENCES headings(id) ON DELETE SET NULL,
  unique_info_to_preserve JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT NOT NULL,
  resolved_by_user BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS duplicate_pairs_project_id_idx ON duplicate_pairs(project_id);

CREATE TABLE IF NOT EXISTS outline_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  level TEXT NOT NULL DEFAULT 'H2',
  text TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  source_heading_id UUID REFERENCES headings(id) ON DELETE SET NULL,
  intent_label TEXT,
  notes TEXT,
  is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
  is_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS outline_nodes_project_id_idx ON outline_nodes(project_id);

CREATE TABLE IF NOT EXISTS outline_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  save_type TEXT NOT NULL DEFAULT 'manual',
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS outline_versions_project_id_idx ON outline_versions(project_id);

CREATE TABLE IF NOT EXISTS assistant_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  action_type TEXT,
  content TEXT NOT NULL,
  structured_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assistant_messages_project_id_idx ON assistant_messages(project_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS activity_logs_user_id_idx ON activity_logs(user_id);
`;
