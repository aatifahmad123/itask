"""Endpoints about the logged-in user's own data. No IDs in the URL: you can only reach your own data."""
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import AvatarUpdate, MeOut, NoteOut, NoteUpdate, PasswordChange
from app.services import note_service, profile_service

router = APIRouter(prefix="/api/me", tags=["My Space & Profile"])


@router.get("/notes", response_model=NoteOut)
def get_notes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return note_service.get_note(db, user)


@router.put("/notes", response_model=NoteOut)
def save_notes(body: NoteUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return note_service.save_note(db, user, body.content)


@router.put("/avatar", response_model=MeOut)
def set_avatar(body: AvatarUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return profile_service.set_avatar(db, user, body.avatar)


@router.delete("/avatar", response_model=MeOut)
def remove_avatar(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return profile_service.remove_avatar(db, user)


@router.put("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Changes your password and logs out every session, this one included: log in again with the new password."""
    profile_service.change_password(db, user, body.current_password, body.new_password)
