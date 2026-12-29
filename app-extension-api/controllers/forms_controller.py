from dependencies.profile import current_profile
from schemas.classroom_schema import ClassroomLinkPayload, ClassroomPublishPayload
from schemas.forms_schema import (
    FormsGeneratePayload,
    FormsGenerateResponse,
    FormsQuizStorePayload,
    FormsQuizStoreResponse,
)
from services.gemini_forms_service import GeminiFormsError, GeminiFormsService
from services.google_classroom_service import GoogleClassroomError, GoogleClassroomService
from services.google_credentials_service import (
    DelegatedUserMissingError,
    OrganizationNotConfiguredError,
    ServiceAccountFileNotFoundError,
)
from services.google_forms_service import GoogleFormsError, GoogleFormsService


router = APIRouter(prefix="/forms", tags=["forms"])


@router.post("/quiz/generate", response_model=FormsGenerateResponse)
async def generate_quiz(
    payload: FormsGeneratePayload,
    owner: dict[str, str] = Depends(current_profile),
):
    try:
        questions = await GeminiFormsService().generate_questions(owner, payload)
        return {"questions": questions}
    except Exception as exc:
        raise forms_http_exception(exc, "No se pudieron generar las preguntas") from exc


@router.post("/quiz/store", response_model=FormsQuizStoreResponse)
async def store_quiz(
    payload: FormsQuizStorePayload,
    owner: dict[str, str] = Depends(current_profile),
):
    try:
        form = GoogleFormsService().create_quiz(owner["email"], payload)
        classroom = GoogleClassroomService().publish(
            owner["email"],
            ClassroomPublishPayload(
                course_id=payload.course_id,
                title=payload.title,
                description=payload.description,
                publication_type=payload.publication_type,
                publish_state=payload.publish_state,
                topic_id=payload.topic_id,
                max_points=sum(question.puntaje for question in payload.questions),
                links=[
                    ClassroomLinkPayload(
                        title=payload.title,
                        url=form["published_url"],
                        # ... resto de parámetros del enlace publicado
                    )
                ],
            ),
        )
        # ... continúa con el manejo de errores y la respuesta al cliente
