"""store the Super Admin in the database (users.is_super_admin)

Until now the Super Admin was whichever admin had SUPER_ADMIN_EMAIL. From here on it is a stored flag, so
SUPER_ADMIN_* are only needed for the very first start. The existing Super Admin is marked by app.seed on the
next start (it still has SUPER_ADMIN_EMAIL then), not here, so this migration does not depend on env vars.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-03
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_super_admin", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    # At most one Super Admin.
    op.create_index(
        "uq_users_one_super_admin",
        "users",
        ["is_super_admin"],
        unique=True,
        postgresql_where=sa.text("is_super_admin"),
        sqlite_where=sa.text("is_super_admin = 1"),
    )


def downgrade() -> None:
    op.drop_index("uq_users_one_super_admin", table_name="users")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_super_admin")
