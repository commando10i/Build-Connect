/**
 * Comparison Score Service
 * Implements transparent, deterministic decision scoring (0-100) and explainable breakdowns.
 */

class ComparisonScoreService {
  /**
   * Calculate a deterministic baseline comparison score based on multiple normalized dimensions
   * @param {object} worker
   * @param {number} worker.averageRating - Rating score (0 to 5)
   * @param {number} worker.totalReviews - Number of reviews received
   * @param {number} worker.experienceYears - Years of experience
   * @param {number|null} worker.hourlyRate - Hourly rate
   * @param {number} worker.totalJobs - Completed jobs count
   * @param {number|null} worker.distanceKm - Distance from customer in km
   * @param {string} worker.availabilityStatus - 'AVAILABLE', 'BUSY', or 'OFFLINE'
   * @returns {object} { comparisonScore, scoreBreakdown, strengths }
   */
  static calculateScore({
    averageRating = 0.0,
    totalReviews = 0,
    experienceYears = 0,
    hourlyRate = 500,
    totalJobs = 0,
    distanceKm = null,
    availabilityStatus = 'AVAILABLE',
  }) {
    // 1. Rating & Credibility Score (Max 30 pts)
    const ratingVal = Math.min(5.0, Math.max(0.0, parseFloat(averageRating) || 0.0));
    const ratingComponent = (ratingVal / 5.0) * 25.0;
    const reviewBonus = Math.min(5.0, ((parseInt(totalReviews, 10) || 0) / 20.0) * 5.0);
    const ratingScore = Math.round((ratingComponent + reviewBonus) * 10) / 10;

    // 2. Proximity Score (Max 25 pts)
    let distanceScore = 15.0; // Default neutral score when distance is not provided
    if (distanceKm !== null && distanceKm !== undefined && !isNaN(distanceKm)) {
      const dist = Math.max(0.0, parseFloat(distanceKm));
      // Full points at 0 km, decaying to 0 points at 25 km
      distanceScore = Math.round(Math.max(0.0, 25.0 * (1.0 - dist / 25.0)) * 10) / 10;
    }

    // 3. Experience Score (Max 20 pts) - Non-linear diminishing returns
    const exp = Math.max(0, parseInt(experienceYears, 10) || 0);
    const experienceScore = Math.round(Math.min(20.0, Math.sqrt(exp) * 6.3245) * 10) / 10;

    // 4. Pricing / Value Score (Max 15 pts)
    const rate = hourlyRate !== null ? Math.max(100, parseFloat(hourlyRate)) : 500;
    let priceScore = 15.0;
    if (rate > 250) {
      priceScore = Math.round(Math.max(3.0, Math.min(15.0, 15.0 * (1.0 - (rate - 250) / 1250.0))) * 10) / 10;
    }

    // 5. Completed Jobs / Track Record Score (Max 10 pts)
    const jobs = Math.max(0, parseInt(totalJobs, 10) || 0);
    const jobsScore = Math.round(Math.min(10.0, (jobs / 50.0) * 10.0) * 10) / 10;

    // Sum Total Score (0 - 100)
    const rawTotal = ratingScore + distanceScore + experienceScore + priceScore + jobsScore;
    const comparisonScore = Math.min(100, Math.max(0, Math.round(rawTotal)));

    // Generate Human-Readable Explainable Strengths
    const strengths = [];

    if (ratingVal >= 4.5) {
      strengths.push(`High customer rating (${ratingVal.toFixed(1)} ★)`);
    } else if (ratingVal >= 4.0) {
      strengths.push(`Good customer rating (${ratingVal.toFixed(1)} ★)`);
    }

    if (distanceKm !== null && distanceKm <= 3.0) {
      strengths.push(`Very close proximity (${distanceKm} km away)`);
    } else if (distanceKm !== null && distanceKm <= 8.0) {
      strengths.push(`Within local neighborhood (${distanceKm} km away)`);
    }

    if (exp >= 5) {
      strengths.push(`Extensive experience (${exp} years)`);
    } else if (exp >= 2) {
      strengths.push(`Solid industry experience (${exp} years)`);
    }

    if (hourlyRate !== null && hourlyRate <= 400) {
      strengths.push(`Competitive pricing (₹${hourlyRate}/hr)`);
    }

    if (jobs >= 25) {
      strengths.push(`Proven track record (${jobs} jobs completed)`);
    }

    if (availabilityStatus === 'AVAILABLE') {
      strengths.push('Currently available for hiring');
    }

    return {
      comparisonScore,
      scoreBreakdown: {
        ratingScore,
        distanceScore,
        experienceScore,
        priceScore,
        jobsScore,
      },
      strengths,
    };
  }
}

module.exports = ComparisonScoreService;
