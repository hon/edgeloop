-- 000-users.sql: 用户身份表（编排层与交易层共享）
-- 幂等：所有 CREATE TABLE 使用 IF NOT EXISTS，索引使用 IF NOT EXISTS

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        VARCHAR(64)  NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    display_name    VARCHAR(128),
    role            VARCHAR(32)  NOT NULL DEFAULT 'trader'
                    CHECK (role IN ('admin', 'trader', 'analyst', 'user')),
    email           VARCHAR(255),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    -- 扩展预留：未来组织/团队多租户
    organization_id UUID,
    -- 扩展预留：灵活属性（偏好设置等），避免频繁 DDL
    metadata        JSONB DEFAULT '{}',
    -- 审计信息
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_login_at   TIMESTAMPTZ
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_role     ON users (role);
