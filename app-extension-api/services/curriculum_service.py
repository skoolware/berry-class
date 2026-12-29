from typing import Any

from pymongo import ASCENDING

from db.mongodb import get_mongodb_database


class CurriculumService:
    def __init__(self) -> None:
        self.mongodb = get_mongodb_database()

    async def list_levels(self) -> list[dict[str, Any]]:
        return await self._list_items("curriculum_levels", {})

    async def list_grades(self, level_id: int) -> list[dict[str, Any]]:
        return await self._list_items("curriculum_grades", {"level_id": level_id})

    async def list_areas(self, level_id: int, grade_id: int) -> list[dict[str, Any]]:
        return await self._list_items(
            "curriculum_areas",
            {
                "level_id": level_id,
                "grade_id": grade_id,
            },
        )

    async def list_competencies(
        self, level_id: int, grade_id: int, area_id: int
    ) -> list[dict[str, Any]]:
        return await self._list_items(
            "curriculum_competencies",
            {
                "level_id": level_id,
                "grade_id": grade_id,
                "area_id": area_id,
            },
        )

    async def _list_items(
        self, collection_name: str, query: dict[str, Any]
    ) -> list[dict[str, Any]]:
        cursor = self.mongodb[collection_name].find(query, {"_id": 0}).sort(
            [("name", ASCENDING)]
        )
        documents = await cursor.to_list(length=None)
        return [serialize_item(document) for document in documents]


def serialize_item(document: dict[str, Any]) -> dict[str, Any]:
    item = {
        "id": document.get("id"),
        # ... resto de campos serializados del documento
    }
