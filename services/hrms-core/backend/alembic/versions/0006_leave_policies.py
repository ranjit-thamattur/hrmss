"""Leave policies on the server (PEAKHRMS-254).

leave_policy_versions     one row per version of a policy: draft (HR) -> approved (Master admin); approved rows never change
leave_policy_assignments  HR's choice when two approved policies fit one person; a new choice ends the old one (kept)

Safe to run twice: a database built by 0001 from today's models already has both tables, and then nothing happens.

Revision ID: 0006_leave_policies
Revises: 0005_tenant_table
Create Date: 2026-12-28
"""
import sqlalchemy as sa
from alembic import op

revision = "0006_leave_policies"
down_revision = "0005_tenant_table"
branch_labels = None
depends_on = None


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def upgrade() -> None:
    have = _tables()
    if "leave_policy_versions" not in have:
        op.create_table(
            "leave_policy_versions",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("client_id", sa.Integer(), nullable=False),
            sa.Column("policy_id", sa.Integer(), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("code", sa.String(16), nullable=False),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("effective_from", sa.Date(), nullable=False),
            sa.Column("status", sa.String(10), nullable=False),
            sa.Column("approval_status", sa.String(10), nullable=False),
            sa.Column("rules", sa.JSON(), nullable=False),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("edit_version", sa.Integer(), nullable=False),
            sa.Column("created_by", sa.String(200), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("edited_by", sa.String(200), nullable=False),
            sa.Column("edited_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("approved_by", sa.String(200), nullable=True),
            sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("client_id", "policy_id", "version", name="uq_leave_policy_versions_version"),
        )
        op.create_index("ix_leave_policy_versions_client_id", "leave_policy_versions", ["client_id"])
        op.create_index("ix_leave_policy_versions_policy_id", "leave_policy_versions", ["policy_id"])
    if "leave_policy_assignments" not in have:
        op.create_table(
            "leave_policy_assignments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("client_id", sa.Integer(), nullable=False),
            sa.Column("person_rid", sa.Integer(), nullable=False),
            sa.Column("policy_id", sa.Integer(), nullable=False),
            sa.Column("assigned_by", sa.String(200), nullable=False),
            sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("ended_by", sa.String(200), nullable=True),
            sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index("ix_leave_policy_assignments_client_id", "leave_policy_assignments", ["client_id"])
        op.create_index("ix_leave_policy_assignments_person_rid", "leave_policy_assignments", ["person_rid"])


def downgrade() -> None:
    have = _tables()
    for table in ("leave_policy_assignments", "leave_policy_versions"):
        if table in have:
            op.drop_table(table)
