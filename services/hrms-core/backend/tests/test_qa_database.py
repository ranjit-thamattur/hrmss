"""PEAKHRMS-244: on QA the app talks to the AWS Postgres through DB_* settings only; never SQLite, never a container."""
import pytest

from app.config import Settings


def test_qa_builds_the_postgres_address_from_db_settings_only():
    s = Settings(environment="qa", database_url="", db_host="qa-db.example.internal", db_port=5432, db_name="hrms_hv",
                 db_username="hrms_app", db_password="p@ss word", db_sslmode="require")
    assert s.database_url == "postgresql+psycopg://hrms_app:p%40ss+word@qa-db.example.internal:5432/hrms_hv?sslmode=require"


@pytest.mark.parametrize("env", ["qa", "prod"])
def test_qa_and_prod_refuse_to_start_without_postgres(env):
    with pytest.raises(RuntimeError, match="AWS Postgres"):
        Settings(environment=env, database_url="", db_host=None, db_name="hrms_hv")


def test_laptops_keep_their_docker_or_sqlite_database():
    assert Settings(environment="local", database_url="postgresql+psycopg://hrms:hrms@db:5432/hrms_hv").database_url.endswith("@db:5432/hrms_hv")
    assert Settings(environment="test", database_url="", db_host=None, db_name="x").is_sqlite
