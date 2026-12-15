/**
 * Every statement is idempotent and additive. Primary keys start with the column each query
 * filters on, so no secondary indexes are needed. Never edit a released entry: append a new one.
 */
export const MIGRATIONS: readonly (readonly [name: string, ddl: string])[] = [
  [
    'v001_app_meta',
    `CREATE TABLE IF NOT EXISTS app_meta (
      meta_key VARCHAR(190) NOT NULL PRIMARY KEY,
      meta_value TEXT NOT NULL
    )`
  ],
  [
    'v002_project_settings',
    `CREATE TABLE IF NOT EXISTS project_settings (
      project_key VARCHAR(64) NOT NULL PRIMARY KEY,
      settings_json TEXT NOT NULL,
      updated_at BIGINT NOT NULL
    )`
  ],
  [
    'v003_controls',
    `CREATE TABLE IF NOT EXISTS controls (
      code VARCHAR(64) NOT NULL PRIMARY KEY,
      framework VARCHAR(64) NOT NULL,
      clause VARCHAR(32) NOT NULL,
      definition_json TEXT NOT NULL
    )`
  ],
  [
    'v004_control_scopes',
    `CREATE TABLE IF NOT EXISTS control_scopes (
      project_key VARCHAR(64) NOT NULL,
      control_code VARCHAR(64) NOT NULL,
      is_enabled INT NOT NULL,
      issue_types_json TEXT NOT NULL,
      policy_page_ari VARCHAR(255),
      policy_reviewed_at BIGINT,
      PRIMARY KEY (project_key, control_code)
    )`
  ],
  [
    'v005_actor_map',
    `CREATE TABLE IF NOT EXISTS actor_map (
      pseudonym VARCHAR(64) NOT NULL PRIMARY KEY,
      account_id VARCHAR(190) NOT NULL,
      is_demo INT NOT NULL,
      created_at BIGINT NOT NULL
    )`
  ],
  [
    'v006_actor_tombstones',
    `CREATE TABLE IF NOT EXISTS actor_tombstones (
      pseudonym VARCHAR(64) NOT NULL PRIMARY KEY,
      erased_at BIGINT NOT NULL
    )`
  ],
  [
    'v007_change_edges',
    `CREATE TABLE IF NOT EXISTS change_edges (
      project_key VARCHAR(64) NOT NULL,
      issue_key VARCHAR(190) NOT NULL,
      implementer_ps VARCHAR(64) NOT NULL,
      approver_ps VARCHAR(64) NOT NULL,
      approved_at BIGINT,
      source VARCHAR(16) NOT NULL,
      pr_ids_json TEXT NOT NULL,
      deploy_ids_json TEXT NOT NULL,
      is_fixture INT NOT NULL,
      PRIMARY KEY (project_key, issue_key)
    )`
  ],
  [
    'v008_graph_facts',
    `CREATE TABLE IF NOT EXISTS graph_facts (
      subject_key VARCHAR(255) NOT NULL,
      fact_type VARCHAR(32) NOT NULL,
      value_json TEXT NOT NULL,
      status VARCHAR(32) NOT NULL,
      fetched_at BIGINT NOT NULL,
      fetched_by_ps VARCHAR(64) NOT NULL,
      PRIMARY KEY (subject_key, fact_type)
    )`
  ],
  [
    'v009_evaluations',
    `CREATE TABLE IF NOT EXISTS evaluations (
      project_key VARCHAR(64) NOT NULL,
      issue_key VARCHAR(190) NOT NULL,
      control_code VARCHAR(64) NOT NULL,
      result VARCHAR(16) NOT NULL,
      checks_json VARCHAR(512) NOT NULL,
      inputs_hash CHAR(64) NOT NULL,
      leaf_hash CHAR(64) NOT NULL,
      engine_version VARCHAR(16) NOT NULL,
      is_fixture INT NOT NULL,
      is_done INT NOT NULL,
      evaluated_at BIGINT NOT NULL,
      PRIMARY KEY (project_key, issue_key, control_code)
    )`
  ],
  [
    'v010_leaves',
    `CREATE TABLE IF NOT EXISTS leaves (
      leaf_hash CHAR(64) NOT NULL PRIMARY KEY,
      leaf_json TEXT NOT NULL
    )`
  ],
  [
    'v011_snapshots',
    `CREATE TABLE IF NOT EXISTS snapshots (
      project_key VARCHAR(64) NOT NULL,
      seq INT NOT NULL,
      prev_hash CHAR(64) NOT NULL,
      merkle_root CHAR(64) NOT NULL,
      snapshot_hash CHAR(64) NOT NULL,
      created_at BIGINT NOT NULL,
      engine_version VARCHAR(16) NOT NULL,
      leaf_count INT NOT NULL,
      anchor_ref VARCHAR(32),
      PRIMARY KEY (project_key, seq)
    )`
  ],
  [
    'v012_snapshot_leaves',
    `CREATE TABLE IF NOT EXISTS snapshot_leaves (
      project_key VARCHAR(64) NOT NULL,
      issue_key VARCHAR(190) NOT NULL,
      control_code VARCHAR(64) NOT NULL,
      from_seq INT NOT NULL,
      to_seq INT NOT NULL,
      leaf_hash CHAR(64) NOT NULL,
      PRIMARY KEY (project_key, issue_key, control_code, from_seq)
    )`
  ],
  [
    'v013_samples',
    `CREATE TABLE IF NOT EXISTS samples (
      project_key VARCHAR(64) NOT NULL,
      id VARCHAR(32) NOT NULL,
      population_json MEDIUMTEXT NOT NULL,
      population_hash CHAR(64) NOT NULL,
      commit_anchor_ref VARCHAR(32),
      seed VARCHAR(255),
      seed_source VARCHAR(16) NOT NULL,
      sample_size INT NOT NULL,
      selected_json TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (project_key, id)
    )`
  ],
  [
    'v014_fixtures',
    `CREATE TABLE IF NOT EXISTS fixtures (
      project_key VARCHAR(64) NOT NULL,
      issue_key VARCHAR(190) NOT NULL,
      kind VARCHAR(16) NOT NULL,
      fixture_json TEXT NOT NULL,
      PRIMARY KEY (project_key, issue_key)
    )`
  ]
];

export const SCHEMA_VERSION = MIGRATIONS.at(-1)![0];
