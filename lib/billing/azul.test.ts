import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { enrollment, mode, protect, verifiedToken } from "./azul";

const c = {
  env: "test" as const,
  id: "0001",
  name: "Example",
  type: "test",
  origin: "https://example.test",
  authKey: randomBytes(32).toString("hex"),
  key: randomBytes(32),
};
const token = "12345678-1234-1234-1234-123456789ABC";
function signed(iso = "00", expiry = "209912") {
  const p = new URLSearchParams({
    IsoCode: iso,
    ResponseMessage: "APROBADA",
    ErrorDescription: "",
    CardNumber: "xxxx...1234",
    DataVaultToken: token,
    DataVaultExpiration: expiry,
    DataVaultBrand: "TEST",
  });
  const signed =
    iso + "APROBADAxxxx...1234" + token + expiry + "TEST" + c.authKey;
  p.set(
    "AuthHash",
    createHmac("sha512", c.authKey)
      .update(Buffer.from(signed, "utf16le"))
      .digest("hex"),
  );
  return p;
}
test("hosted token registration contains no sale fields or secret", () => {
  const req = enrollment(c, "test");
  assert.equal(
    req.action,
    "https://pruebas.azul.com.do/PaymentPage/?Datavault=1",
  );
  assert.equal(req.fields.TrxType, "CREATE");
  assert.equal(req.fields.DataVaultToken, "");
  for (const k of ["Amount", "OrderNumber", "CurrencyCode", "ITBIS", "AuthKey"])
    assert.ok(!(k in req.fields));
  assert.ok(!JSON.stringify(req).includes(c.authKey));
});
test("only signed approved, unexpired token is accepted", () => {
  assert.equal(verifiedToken(signed(), c)?.token, token);
  assert.equal(verifiedToken(signed("05"), c), null);
  assert.equal(verifiedToken(signed("00", "200001"), c), null);
  const fake = signed();
  fake.set("DataVaultToken", token.toLowerCase());
  assert.equal(verifiedToken(fake, c), null);
  const repeated = signed();
  repeated.append("isocode", "00");
  assert.equal(verifiedToken(repeated, c), null);
  assert.equal(verifiedToken(new URLSearchParams(), c), null);
});
test("stored references are encrypted with a fresh nonce", () => {
  const sealed = protect(c, "example", token);
  assert.ok(!sealed.includes(token));
  assert.notEqual(sealed, protect(c, "example", token));
});
test("test enrollment is blocked on Vercel production", () => {
  const original = process.env;
  try {
    process.env = {
      ...original,
      AZUL_CARD_MODE: "test",
      VERCEL_ENV: "production",
    };
    assert.throws(mode);
    process.env.AZUL_CARD_MODE = "off";
    assert.equal(mode(), null);
  } finally {
    process.env = original;
  }
});
