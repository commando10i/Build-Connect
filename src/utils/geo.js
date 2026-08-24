/**
 * Geographic Distance Utilities
 * Implements the Haversine formula for spherical distance calculations on Earth.
 */

// Earth's mean radius in kilometers
const EARTH_RADIUS_KM = 6371.0;

/**
 * Convert degrees to radians
 * @param {number} deg
 * @returns {number}
 */
const toRadians = (deg) => (deg * Math.PI) / 180.0;

/**
 * Calculate the great-circle distance between two geographic coordinates using the Haversine formula
 * @param {number} lat1 - Latitude of point 1 in degrees
 * @param {number} lon1 - Longitude of point 1 in degrees
 * @param {number} lat2 - Latitude of point 2 in degrees
 * @param {number} lon2 - Longitude of point 2 in degrees
 * @returns {number|null} Distance in kilometers rounded to 2 decimal places, or null if coordinates are invalid
 */
const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  // Validate coordinates
  if (
    lat1 === null || lat1 === undefined || isNaN(lat1) ||
    lon1 === null || lon1 === undefined || isNaN(lon1) ||
    lat2 === null || lat2 === undefined || isNaN(lat2) ||
    lon2 === null || lon2 === undefined || isNaN(lon2)
  ) {
    return null;
  }

  const p1Lat = parseFloat(lat1);
  const p1Lon = parseFloat(lon1);
  const p2Lat = parseFloat(lat2);
  const p2Lon = parseFloat(lon2);

  // Validate range
  if (p1Lat < -90 || p1Lat > 90 || p2Lat < -90 || p2Lat > 90) return null;
  if (p1Lon < -180 || p1Lon > 180 || p2Lon < -180 || p2Lon > 180) return null;

  // Haversine calculation
  const dLat = toRadians(p2Lat - p1Lat);
  const dLon = toRadians(p2Lon - p1Lon);

  const radLat1 = toRadians(p1Lat);
  const radLat2 = toRadians(p2Lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = EARTH_RADIUS_KM * c;

  return Math.round(distance * 100) / 100;
};

module.exports = {
  calculateDistanceKm,
  EARTH_RADIUS_KM,
};
