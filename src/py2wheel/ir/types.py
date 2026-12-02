from enum import Enum


class Type(str, Enum):
    INT = "int"
    FLOAT = "float"
    BOOL = "bool"
    STR = "str"
    NONE = "None"
    INTS = "list[int]"
    FLOATS = "list[float]"
    BOOLS = "list[bool]"
    RANGE = "range"  # internal iterator only
    SELF = "Self"  # result of a native class factory


ELEMENT = {Type.INTS: Type.INT, Type.FLOATS: Type.FLOAT, Type.BOOLS: Type.BOOL}
LIST_OF = {element: sequence for sequence, element in ELEMENT.items()}
