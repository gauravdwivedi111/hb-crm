import { config } from '../config/env.js';
import { BadRequestError } from '../utils/errors.js';

export interface GstAddressDetails {
  buildingNumber?: string;
  buildingName?: string;
  street?: string;
  locality?: string;
  district?: string;
  state?: string;
  pincode?: string;
  fullAddress: string;
}

export interface GstLookupResponse {
  success: boolean;
  configured: boolean;
  gstin: string;
  legalName?: string;
  tradeName?: string;
  status?: string;
  constitution?: string;
  pan?: string;
  state?: string;
  address?: GstAddressDetails;
  fullAddress?: string;
  registrationDate?: string;
  message?: string;
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const GST_STATE_MAP: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
};

const PAN_ENTITY_MAP: Record<string, string> = {
  C: 'Company / Private Limited',
  P: 'Sole Proprietor / Individual',
  H: 'Hindu Undivided Family (HUF)',
  F: 'Partnership / LLP',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government Entity',
};

export class GstService {
  /**
   * Look up live GST taxpayer details from RapidAPI (or fall back gracefully).
   */
  public async lookup(gstinRaw: string): Promise<GstLookupResponse> {
    const cleanGst = (gstinRaw || '').trim().toUpperCase();

    if (!cleanGst || cleanGst.length !== 15 || !GSTIN_REGEX.test(cleanGst)) {
      throw new BadRequestError('Invalid GSTIN format. Must be a 15-character Indian GST number.');
    }

    const stateCode = cleanGst.substring(0, 2);
    const offlineState = GST_STATE_MAP[stateCode] || 'Unknown State';
    const pan = cleanGst.substring(2, 12);
    const entityCode = pan[3] || '';
    const offlineConstitution = PAN_ENTITY_MAP[entityCode] || 'Other Entity';

    // Check if RapidAPI is configured
    if (!config.gst.rapidApiKey) {
      console.info(`[GST] RAPIDAPI_KEY is not configured. Returning offline structural details for ${cleanGst}.`);
      return {
        success: true,
        configured: false,
        gstin: cleanGst,
        pan,
        state: offlineState,
        constitution: offlineConstitution,
        message: 'RAPIDAPI_KEY is not configured in server environment. Add RAPIDAPI_KEY in Render to enable live auto-fill of Legal Name and Principal Address.',
      };
    }

    try {
      // Prioritize v2 endpoint (/api/v2/profile/{gstin}), then fallback to legacy v1 paths
      const candidatePaths = [
        `/api/v2/profile/${cleanGst}`,
        `/free/gstin/${cleanGst}`,
        `/gstin/${cleanGst}`,
      ];

      let res: Response | null = null;
      let lastStatus = 0;
      let lastBodyText = '';

      for (const path of candidatePaths) {
        const url = `https://${config.gst.rapidApiHost}${path}`;
        console.info(`[GST] Querying live GST data from ${url}...`);

        try {
          const attemptRes = await fetch(url, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
              'x-rapidapi-key': config.gst.rapidApiKey,
              'x-rapidapi-host': config.gst.rapidApiHost,
            },
          });

          // Handle 202 DATA_NOT_READY (provider queued live retrieval, wait and retry once)
          if (attemptRes.status === 202) {
            console.info(`[GST] Received 202 DATA_NOT_READY for ${cleanGst}, waiting 1.5s for ready state...`);
            await new Promise((resolve) => setTimeout(resolve, 1500));
            const retryRes = await fetch(url, {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
                'x-rapidapi-key': config.gst.rapidApiKey,
                'x-rapidapi-host': config.gst.rapidApiHost,
              },
            });
            if (retryRes.ok) {
              res = retryRes;
              break;
            }
          }

          if (attemptRes.ok) {
            res = attemptRes;
            break;
          }

          lastStatus = attemptRes.status;
          lastBodyText = await attemptRes.text();
          console.warn(`[GST] Path ${path} returned status ${lastStatus}: ${lastBodyText.substring(0, 200)}`);

          // Stop if auth failed so we don't spam bad credentials
          if (lastStatus === 401 || lastStatus === 403) {
            break;
          }
        } catch (fetchErr) {
          console.warn(`[GST] Request to ${url} failed:`, fetchErr);
        }
      }

      if (!res || !res.ok) {
        console.error(`[GST] All RapidAPI paths failed. Last status: ${lastStatus}`);

        let userMsg = `RapidAPI returned status ${lastStatus || 404}.`;
        const lowerBody = (lastBodyText || '').toLowerCase();

        if (lastStatus === 401 || lastStatus === 403) {
          userMsg = 'Invalid RapidAPI key or monthly subscription limit reached. Please verify your RapidAPI credentials.';
        } else if (lastStatus === 429) {
          userMsg = 'RapidAPI rate limit reached. Please wait a moment and try again.';
        } else if (lowerBody.includes('not found') || lowerBody.includes('not_found') || lowerBody.includes('invalid')) {
          userMsg = `GSTIN ${cleanGst} was not found in the active taxpayer database. Please verify the GST number.`;
        } else if (lastStatus === 404) {
          userMsg = 'The GST profile endpoint returned 404. Please check that your RapidAPI plan for "GST Return Status" is active or verify the GST number.';
        }

        return {
          success: false,
          configured: true,
          gstin: cleanGst,
          pan,
          state: offlineState,
          constitution: offlineConstitution,
          message: userMsg,
        };
      }

      const json = (await res.json()) as Record<string, unknown>;
      const payload = ((json?.data || json?.result || (json?.data as Record<string, unknown>)?.gstin || json || {}) as Record<string, unknown>);

      const getString = (val: unknown): string => (typeof val === 'string' ? val.trim() : '');

      // Extract Legal Name and Trade Name (handle v2 and v1 schemas)
      const legalName = (
        getString(payload.legal_name) ||
        getString(payload.lgnm) ||
        getString(payload.legalName) ||
        getString(payload.trade_name) ||
        getString(payload.tradeName)
      );

      const tradeName = (
        getString(payload.trade_name) ||
        getString(payload.tradeName) ||
        getString(payload.trade_nam) ||
        getString(payload.lgnm) ||
        getString(payload.legal_name) ||
        getString(payload.legalName)
      );

      const status = (
        getString(payload.status) ||
        getString(payload.sts) ||
        getString(payload.current_status) ||
        'Active'
      );

      const constitution = (
        getString(payload.constitution_of_business) ||
        getString(payload.constitution) ||
        getString(payload.ctb) ||
        getString(payload.entity_type) ||
        offlineConstitution
      );

      const registrationDate = (
        payload.registration_date ||
        payload.registrationDate ||
        payload.rgdt
      ) as string | undefined;

      // Extract & Format Principal Place of Business Address (handle v2 and v1 schemas)
      const rawAddr = (
        payload.principal_place_of_business ||
        payload.adr ||
        (payload.pradr as Record<string, unknown> | undefined)?.addr ||
        payload.principal_address ||
        payload.principalPlaceOfBusiness ||
        payload.address ||
        {}
      );

      let fullAddress = '';
      let buildingNumber: string | undefined;
      let buildingName: string | undefined;
      let street: string | undefined;
      let locality: string | undefined;
      let district: string | undefined;
      let state: string | undefined;
      let pincode: string | undefined;

      if (typeof rawAddr === 'string' && rawAddr.trim()) {
        fullAddress = rawAddr.trim();
      } else if (typeof rawAddr === 'object' && rawAddr !== null) {
        const addrObj = rawAddr as Record<string, unknown>;
        buildingNumber = (getString(addrObj.bno) || getString(addrObj.building_number) || getString(addrObj.buildingNumber));
        buildingName = (getString(addrObj.bnm) || getString(addrObj.building_name) || getString(addrObj.buildingName));
        street = (getString(addrObj.st) || getString(addrObj.street_name) || getString(addrObj.street));
        locality = (getString(addrObj.loc) || getString(addrObj.locality) || getString(addrObj.city) || getString(addrObj.location));
        district = (getString(addrObj.dst) || getString(addrObj.district));
        state = (getString(addrObj.stcd) || getString(addrObj.state_name) || getString(addrObj.state) || offlineState);
        pincode = (getString(addrObj.pncd) || getString(addrObj.pin_code) || getString(addrObj.pincode) || getString(addrObj.postalCode));

        const addressComponents = [
          buildingNumber ? `${buildingNumber}` : '',
          buildingName,
          street,
          locality,
          district,
          state,
          pincode ? `PIN: ${pincode}` : '',
        ].filter(Boolean);

        fullAddress = addressComponents.join(', ');
      }

      if (!fullAddress) {
        fullAddress = offlineState;
      }

      return {
        success: true,
        configured: true,
        gstin: cleanGst,
        legalName: legalName || undefined,
        tradeName: tradeName || undefined,
        status,
        constitution,
        pan,
        state,
        registrationDate,
        address: {
          buildingNumber: buildingNumber || undefined,
          buildingName: buildingName || undefined,
          street: street || undefined,
          locality: locality || undefined,
          district: district || undefined,
          state: state || undefined,
          pincode: pincode || undefined,
          fullAddress,
        },
        fullAddress,
      };
    } catch (err) {
      console.error(`[GST] Exception during RapidAPI request for ${cleanGst}:`, err);
      return {
        success: false,
        configured: true,
        gstin: cleanGst,
        pan,
        state: offlineState,
        constitution: offlineConstitution,
        message: err instanceof Error ? err.message : 'Unable to connect to GST lookup provider.',
      };
    }
  }
}

export const gstService = new GstService();
