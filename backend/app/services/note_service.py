"""Personal notes for "My Space". Each user can only ever read/write their own note."""
from sqlalchemy.orm import Session

from app.models import User, UserNote
from app.schemas import NoteOut


def get_note(db: Session, user: User) -> NoteOut:
    note = db.get(UserNote, user.id)
    if note is None:
        return NoteOut(content="", updated_at=None)
    return NoteOut(content=note.content, updated_at=note.updated_at)


def save_note(db: Session, user: User, content: str) -> NoteOut:
    note = db.get(UserNote, user.id)
    if note is None:
        note = UserNote(user_id=user.id, content=content)
        db.add(note)
    else:
        note.content = content
    db.commit()
    db.refresh(note)
    return NoteOut(content=note.content, updated_at=note.updated_at)
