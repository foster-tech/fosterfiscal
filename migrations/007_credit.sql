ALTER TABLE invoice_drafts DROP CONSTRAINT IF EXISTS invoice_drafts_document_type_check,
 ADD CONSTRAINT invoice_drafts_document_type_check CHECK (document_type IN (31,34));
ALTER TABLE dgii_inbound_documents ADD COLUMN IF NOT EXISTS fiscal_scope text NOT NULL DEFAULT 'legacy';
ALTER TABLE dgii_inbound_documents DROP CONSTRAINT IF EXISTS dgii_inbound_documents_identity_unique,
 ADD CONSTRAINT dgii_inbound_documents_identity_unique UNIQUE(fiscal_scope,document_kind,sender_rnc,receiver_rnc,encf);
