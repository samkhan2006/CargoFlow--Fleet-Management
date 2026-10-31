import math
import logging
import requests
from typing import List, Tuple, Dict, Any
from django.conf import settings

logger = logging.getLogger(__name__)


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance between two points in kilometers."""
    R = 6371.0  # Earth's radius in kilometers
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


def estimate_route(points: List[Tuple[float, float]]) -> Dict[str, Any]:
    """
    Estimate road route, distance (km), duration (hours), and polyline coordinates.
    Tries the open OSRM routing engine first; gracefully falls back to haversine distance
    with highway tortuosity factor if the external service times out or is unreachable.
    
    :param points: List of (latitude, longitude) tuples in traversal order.
    """
    if len(points) < 2:
        return {
            'status': 'error',
            'detail': 'At least two coordinate pairs (origin and destination) are required.',
            'distance_km': 0.0,
            'estimated_distance_km': 0.0,
            'duration_hours': 0.0,
            'estimated_duration_hours': 0.0,
            'coordinates': points,
            'source': 'insufficient_points',
            'service_used': 'insufficient_points',
        }

    # Format for OSRM: {lon},{lat};{lon},{lat}...
    osrm_coords = ';'.join(f"{lon:.6f},{lat:.6f}" for lat, lon in points)
    osrm_base = getattr(settings, 'OSRM_BASE_URL', 'https://router.project-osrm.org').rstrip('/')
    url = f"{osrm_base}/route/v1/driving/{osrm_coords}?overview=full&geometries=geojson"

    try:
        response = requests.get(url, timeout=3.0, headers={'User-Agent': 'FleetoraLogisticsPlatform/1.0'})
        if response.status_code == 200:
            data = response.json()
            if data.get('code') == 'Ok' and data.get('routes'):
                route = data['routes'][0]
                distance_km = round(route['distance'] / 1000.0, 2)
                duration_hours = round(route['duration'] / 3600.0, 2)
                # OSRM geojson coordinates are [lon, lat] -> convert to [lat, lon] for Leaflet
                geometry_coords = [
                    [pt[1], pt[0]] for pt in route['geometry']['coordinates']
                ]
                return {
                    'status': 'success',
                    'source': 'osrm',
                    'service_used': 'OSRM Engine',
                    'distance_km': distance_km,
                    'estimated_distance_km': distance_km,
                    'duration_hours': duration_hours,
                    'estimated_duration_hours': duration_hours,
                    'coordinates': geometry_coords,
                }
    except Exception as e:
        logger.warning(f"OSRM routing request failed or timed out: {e}. Falling back to internal haversine road estimation.")

    # Haversine fallback with road winding/tortuosity factor (1.28)
    total_km = 0.0
    for i in range(len(points) - 1):
        p1 = points[i]
        p2 = points[i + 1]
        leg_dist = haversine_distance(p1[0], p1[1], p2[0], p2[1])
        total_km += leg_dist

    # Road network factor
    road_km = round(total_km * 1.28, 2)
    # Average commercial truck freight speed in India / regional highways: 50 km/h
    est_hours = round(road_km / 50.0, 2)

    return {
        'status': 'success',
        'source': 'haversine_fallback',
        'service_used': 'Haversine Highway Model',
        'distance_km': road_km,
        'estimated_distance_km': road_km,
        'duration_hours': est_hours,
        'estimated_duration_hours': est_hours,
        'coordinates': [[p[0], p[1]] for p in points],
    }
