-- Тестовая схема для QA
-- Восстановлена по SQL запросам backend doska
-- Только для локальной проверки не для продакшена
-- Полная схема бд.sql в репозитории отсутствует

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text,
  display_name text,
  status text NOT NULL DEFAULT 'active',
  organization_id uuid,
  last_login_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id),
  name text NOT NULL,
  description text,
  created_by uuid REFERENCES users(id),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  added_by uuid REFERENCES users(id),
  UNIQUE (workspace_id, user_id)
);

CREATE TABLE boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id uuid,
  folder_id uuid,
  title text NOT NULL,
  description text,
  owner_id uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'active',
  visibility text NOT NULL DEFAULT 'private',
  canvas_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  current_version_no integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE board_objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  frame_id uuid,
  parent_object_id uuid,
  object_type text,
  name text,
  x double precision,
  y double precision,
  width double precision,
  height double precision,
  rotation double precision,
  z_index integer NOT NULL DEFAULT 0,
  is_locked boolean NOT NULL DEFAULT false,
  content jsonb,
  style jsonb,
  metadata jsonb,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE frames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title text,
  x double precision,
  y double precision,
  width double precision,
  height double precision,
  rotation double precision,
  z_index integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  style jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_object_id uuid,
  target_object_id uuid,
  source_anchor text,
  target_anchor text,
  routing jsonb,
  label text,
  style jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE board_members (
  board_id uuid NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'viewer',
  expires_at timestamptz,
  UNIQUE (board_id, user_id)
);

CREATE TABLE board_team_access (
  board_id uuid NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  team_id uuid NOT NULL,
  UNIQUE (board_id, team_id)
);

CREATE TABLE team_members (
  team_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (team_id, user_id)
);
