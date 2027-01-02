"""Attendance register on the server (PEAKHRMS-255).

attendance_days         one record per job and day; unique on client + job + day, which is what stops duplicates
attendance_imports      one row per saved upload (the "last upload" time on the register)
attendance_corrections  the values before each HR correction or confirmed import replacement (append-only)

Safe to run twice: a database built by 0001 from today's models already has the tables, and then nothing happens.

Revision ID: 0007_attendance_register
Revises: 0006_leave_policies
Create Date: 2027-01-02
"""
import sqlalchemy as sa
from alembic import op

revision = "0007_attendance_register"
down_revision = "0006_leave_policies"
branch_labels = None
depends_on = None

TABLES = ("attendance_corrections", "attendance_imports", "attendance_days")


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def _stamp(nullable: bool = False) -> sa.Column:
    return sa.Column(sa.DateTime(timezone=True), nullable=nullable)


def upgrade() -> None:
    have = _tables()
    if "attendance_days" not in have:
        op.create_table(
            "attendance_days",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("client_id", sa.Integer(), nullable=False),
            sa.Column("assignment_rid", sa.Integer(), nullable=False),
            sa.Column("person_rid", sa.Integer(), nullable=False),
            sa.Column("employee_code", sa.String(40), nullable=False),
            sa.Column("day", sa.Date(), nullable=False),
            sa.Column("status", sa.String(30), nullable=False),
            sa.Column("biometric_code", sa.String(2), nullable=True),
            sa.Column("check_in", sa.String(16), nullable=True),
            sa.Column("check_out", sa.String(16), nullable=True),
            sa.Column("hours", sa.Numeric(6, 2), nullable=True),
            sa.Column("remarks", sa.Text(), nullable=True),
            sa.Column("source", sa.String(20), nullable=False),
            sa.Column("import_id", sa.Integer(), nullable=True),
            sa.Column("edit_version", sa.Integer(), nullable=False),
            sa.Column("reviewed_by", sa.String(200), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by", sa.String(200), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_by", sa.String(200), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("client_id", "assignment_rid", "day", name="uq_attendance_days_job_day"),
        )
        for col in ("client_id", "assignment_rid", "person_rid", "day"):
            op.create_index(f"ix_attendance_days_{col}", "attendance_days", [col])
    if "attendance_imports" not in have:
        op.create_table(
            "attendance_imports",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("client_id", sa.Integer(), nullable=False),
            sa.Column("file_name", sa.String(255), nullable=True),
            sa.Column("date_from", sa.Date(), nullable=False),
            sa.Column("date_to", sa.Date(), nullable=False),
            sa.Column("imported_by", sa.String(200), nullable=False),
            sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("inserted", sa.Integer(), nullable=False),
            sa.Column("replaced", sa.Integer(), nullable=False),
            sa.Column("unchanged", sa.Integer(), nullable=False),
            sa.Column("skipped", sa.Integer(), nullable=False),
        )
        op.create_index("ix_attendance_imports_client_id", "attendance_imports", ["client_id"])
    if "attendance_corrections" not in have:
        op.create_table(
            "attendance_corrections",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("client_id", sa.Integer(), nullable=False),
            sa.Column("attendance_id", sa.Integer(), nullable=False),
            sa.Column("kind", sa.String(20), nullable=False),
            sa.Column("before", sa.JSON(), nullable=False),
            sa.Column("after", sa.JSON(), nullable=False),
            sa.Column("reason", sa.Text(), nullable=False),
            sa.Column("actor", sa.String(200), nullable=False),
            sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_attendance_corrections_client_id", "attendance_corrections", ["client_id"])
        op.create_index("ix_attendance_corrections_attendance_id", "attendance_corrections", ["attendance_id"])


def downgrade() -> None:
    have = _tables()
    for table in TABLES:
        if table in have:
            op.drop_table(table)
