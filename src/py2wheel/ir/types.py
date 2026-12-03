from dataclasses import dataclass
from enum import Enum


class Type(str, Enum):
    INT = "int"
    FLOAT = "float"
    BOOL = "bool"
    STR = "str"
    BYTES = "bytes"
    NONE = "None"
    INTS = "list[int]"
    FLOATS = "list[float]"
    BOOLS = "list[bool]"
    STRS = "list[str]"
    STR_INT_DICT = "dict[str, int]"
    INT_SET = "set[int]"
    STR_SET = "set[str]"
    RANGE = "range"  # internal iterator only
    SELF = "Self"  # result of a native class factory


ELEMENT = {Type.INTS: Type.INT, Type.FLOATS: Type.FLOAT, Type.BOOLS: Type.BOOL, Type.STRS: Type.STR}
LIST_OF = {element: sequence for sequence, element in ELEMENT.items()}
SET_ELEMENT = {Type.INT_SET: Type.INT, Type.STR_SET: Type.STR}
SET_OF = {element: collection for collection, element in SET_ELEMENT.items()}
ITERABLE_ELEMENT = ELEMENT | SET_ELEMENT | {Type.STR: Type.STR, Type.BYTES: Type.INT}
SCALARS = frozenset({Type.INT, Type.FLOAT, Type.BOOL, Type.STR, Type.BYTES, Type.NONE})


@dataclass(frozen=True)
class TupleType:
    items: tuple[Type, ...]

    @property
    def value(self) -> str:
        return "tuple[" + (", ".join(item.value for item in self.items) or "()") + "]"


ValueType = Type | TupleType
