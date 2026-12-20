import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";

export class JwtVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JwtVerificationError";
  }
}

export interface VerifiedManagementClaims {
  sub: string;
  aud: string | string[];
  iat?: number;
  exp?: number;
}

export type JwksResolver = JWTVerifyGetKey | CryptoKey;

const jwksCache = new Map<string, JWTVerifyGetKey>();

function getRemoteJwks(trmnlBaseUrl: string): JWTVerifyGetKey {
  const jwksUrl = `${trmnlBaseUrl.replace(/\/+$/, "")}/.well-known/jwks.json`;
  let resolver = jwksCache.get(jwksUrl);
  if (!resolver) {
    resolver = createRemoteJWKSet(new URL(jwksUrl), {
      cacheMaxAge: 10 * 60 * 1000, // 10 minutes
      cooldownDuration: 30 * 1000,
    });
    jwksCache.set(jwksUrl, resolver);
  }
  return resolver;
}

/**
 * Verify the RS256 JWT TRMNL appends to `plugin_management_url`.
 *
 * Official TRMNL docs:
 * - Signed RS256 with `kid` header; public keys live at `https://trmnl.com/.well-known/jwks.json`
 * - `sub` must match the `uuid` query param
 * - `aud` must match your plugin's Client ID
 * - Expires 2 minutes after TRMNL issues it
 */
export async function verifyManagementJwt(params: {
  token: string;
  expectedUuid: string;
  clientId: string;
  trmnlBaseUrl: string;
  jwks?: JwksResolver;
}): Promise<VerifiedManagementClaims> {
  const { token, expectedUuid, clientId, trmnlBaseUrl, jwks } = params;

  if (!token || !expectedUuid) {
    throw new JwtVerificationError("Missing uuid or jwt parameter");
  }
  if (!clientId) {
    throw new JwtVerificationError("Server missing TRMNL_CLIENT_ID configuration");
  }

  const keyResolver = jwks ?? getRemoteJwks(trmnlBaseUrl);

  try {
    const { payload } = await jwtVerify(token, keyResolver as JWTVerifyGetKey, {
      algorithms: ["RS256"],
      audience: clientId,
      subject: expectedUuid,
    });

    if (payload.sub !== expectedUuid) {
      throw new JwtVerificationError("JWT subject does not match uuid");
    }

    return {
      sub: payload.sub,
      aud: payload.aud ?? clientId,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch (err) {
    if (err instanceof JwtVerificationError) throw err;
    const message = err instanceof Error ? err.message : "JWT verification failed";
    throw new JwtVerificationError(message);
  }
}
