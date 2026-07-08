-- Session B.2c hotfix — extend professional_documents to match mobile shape.
-- Mobile uploads carry a doc_number (NIN, license #, plate #) and an
-- expires_at (license/insurance expiry). Also expand the doc_type domain
-- to cover the vehicle-side docs the mobile UI collects.

ALTER TABLE professional_documents
  ADD COLUMN IF NOT EXISTS doc_number  text,
  ADD COLUMN IF NOT EXISTS expires_at  date;

-- Legacy allowed doc_type domain was: nin, drivers_license, proof_of_address,
-- passport_photo, professional_id. We now also allow: vehicle_registration,
-- insurance, vehicle_photo (all set by the /(provider)/verification screen).
-- No constraint drop needed — the column is plain text; the endpoint enforces
-- the allow-list at the API layer. This migration is documentation-only for
-- the domain widening.
