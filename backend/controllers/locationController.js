const asyncHandler = require("../utils/asyncHandler");
const { success } = require("../utils/apiResponse");
const AppError = require("../utils/AppError");
const {
  SERVICE_REGIONS,
  isServiceAvailableState,
  resolveServiceState,
  getRegionDetails,
  getDistrictsForRegion
} = require("../config/indiaLocations");

/**
 * Returns active Bylot service regions (Tamil Nadu only).
 * GET /api/locations/states
 */
const getStatesAndUTs = asyncHandler(async (req, res) => {
  const regions = SERVICE_REGIONS.map((r) => ({
    code: r.code,
    name: r.name,
    type: r.type
  }));

  res.set("Cache-Control", "public, max-age=86400");
  return success(res, "Bylot active service regions fetched successfully", {
    country: "India",
    serviceArea: "Tamil Nadu",
    totalStates: regions.length,
    totalUnionTerritories: 0,
    totalRegions: regions.length,
    regions
  });
});

/**
 * Returns districts for an active Bylot service state (Tamil Nadu only).
 * GET /api/locations/states/:codeOrState/districts
 */
const getDistricts = asyncHandler(async (req, res) => {
  const { codeOrState } = req.params;
  const region = getRegionDetails(codeOrState);

  if (!region) {
    throw new AppError("Bylot service is currently available only in Tamil Nadu.", 400);
  }

  const districts = getDistrictsForRegion(region.code);

  res.set("Cache-Control", "public, max-age=86400");
  return success(res, `Districts for ${region.name} fetched successfully`, {
    country: "India",
    state: region.name,
    code: region.code,
    type: region.type,
    districts
  });
});

/**
 * Verifies whether a given state string is an active Bylot service region (Tamil Nadu only).
 * GET /api/locations/verify?state=...
 */
const verifyLocation = asyncHandler(async (req, res) => {
  const rawInput = req.query.state;
  if (!rawInput || typeof rawInput !== "string" || !rawInput.trim()) {
    throw new AppError("Missing state parameter for verification", 400);
  }
  const stateInput = rawInput.trim().slice(0, 100);

  if (!isServiceAvailableState(stateInput)) {
    return res.status(400).json({
      success: false,
      message: `Bylot service is currently available only in Tamil Nadu (requested: '${stateInput}').`,
      data: { valid: false, input: stateInput, serviceArea: "Tamil Nadu" }
    });
  }

  const canonicalName = resolveServiceState(stateInput);
  const details = getRegionDetails(stateInput);

  return success(res, "State verified successfully", {
    valid: true,
    canonicalState: canonicalName,
    code: details?.code,
    type: details?.type,
    country: "India",
    serviceArea: "Tamil Nadu"
  });
});

module.exports = {
  getStatesAndUTs,
  getDistricts,
  verifyLocation
};
