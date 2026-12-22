# SPDX-License-Identifier: Apache-2.0
# Copyright 2021 Christian Perwass

"""Geometric entity and operator data classes plus analysis functions.

Provides algebra-independent data classes for geometric entities
(e.g. Point, Line, Plane) and operators (e.g. Rotor, Translator),
plus analysis functions to extract geometric meaning from
multivectors/blades.
"""

from ._geometry import (
    Geometry,
)
from .analysis import (
    analyze,
    analyze_entity,
    analyze_operator,
)
from .create import (
    create,
    create_entity,
    create_operator,
)
from .mask import (
    create_var,
    mask_for,
)
from .refine import (
    refine,
    refine_entity,
)
from .random import (
    Constant,
    Distribution,
    Normal,
    RndDirection,
    RndEntity,
    RndMV,
    RndPoint,
    Uniform,
)
from .entities import (
    Arc,
    Box,
    Circle,
    Cone,
    Conic,
    Cylinder,
    Direction,
    Disk,
    EConicKind,
    EQuadricKind,
    Ellipse,
    Ellipsoid,
    Entity,
    Frustum,
    HDirection,
    HPoint,
    Hyperbola,
    Hyperboloid,
    ImagCircle,
    ImagPointPair,
    ImagSphere,
    Line,
    LinePair,
    Mesh,
    MeshGroup,
    ParallelLinePair,
    Parabola,
    Paraboloid,
    PartialDisk,
    Plane,
    PlanePair,
    ParallelPlanePair,
    PlaneConic,
    PlaneConicPair,
    Curve,
    Point,
    PointPair,
    PointSet,
    Quadric2D,
    Quadric3D,
    Rectangle2D,
    RegularPolygon,
    Space,
    Sphere,
    regular_polygon,
)
from .operators import (
    Dilator,
    GeneralRotor,
    Inversion,
    Motor,
    Operator,
    Reflection,
    ReflectionLine,
    ReflectionPlane,
    ReflectionPoint,
    Rotor,
    Translator,
    TripleReflection,
    TwistBivector,
)
from .matrix import (
    Matrix,
    MatrixProvider,
)
from .frame import (
    CoordinateFrame,
    OpenCVFrame,
)
from .transform import Transform

__all__ = [
    # Entities
    "Arc",
    "Box",
    "Circle",
    "Cone",
    "Conic",
    "Cylinder",
    "Direction",
    "Disk",
    "EConicKind",
    "EQuadricKind",
    "Ellipse",
    "Ellipsoid",
    "Entity",
    "Frustum",
    "HDirection",
    "HPoint",
    "Hyperbola",
    "Hyperboloid",
    "ImagCircle",
    "ImagPointPair",
    "ImagSphere",
    "Line",
    "LinePair",
    "Mesh",
    "MeshGroup",
    "ParallelLinePair",
    "Parabola",
    "Paraboloid",
    "PartialDisk",
    "Plane",
    "PlanePair",
    "ParallelPlanePair",
    "PlaneConic",
    "PlaneConicPair",
    "Curve",
    "Point",
    "PointPair",
    "PointSet",
    "Quadric2D",
    "Quadric3D",
    "Rectangle2D",
    "RegularPolygon",
    "Space",
    "Sphere",
    "regular_polygon",
    # Operators
    "Dilator",
    "GeneralRotor",
    "Inversion",
    "Motor",
    "Operator",
    "Reflection",
    "ReflectionLine",
    "ReflectionPlane",
    "ReflectionPoint",
    "Rotor",
    "Translator",
    "TripleReflection",
    "TwistBivector",
    # Matrix + matrix provider protocol
    "Matrix",
    "MatrixProvider",
    # Coordinate frames
    "CoordinateFrame",
    "OpenCVFrame",
    # Transform (canonical TRS placement node)
    "Transform",
    # Geometry facade
    "Geometry",
    # Analysis
    "analyze",
    "analyze_entity",
    "analyze_operator",
    # Creation
    "create",
    "create_entity",
    "create_operator",
    # Variable / blade-mask helpers
    "create_var",
    "mask_for",
    # Refinement
    "refine",
    "refine_entity",
    # Random generation
    "Constant",
    "Distribution",
    "Normal",
    "RndDirection",
    "RndEntity",
    "RndMV",
    "RndPoint",
    "Uniform",
]
