-- Who uploaded a document's current file: the applicant, or the admin who was
-- impersonating them. Null for a document Credibled fetched and for uploads
-- made before this was recorded.
ALTER TABLE "app_db"."kyc_documents" ADD COLUMN "uploaded_by" text;--> statement-breakpoint
ALTER TABLE "app_db"."kyc_documents" ADD CONSTRAINT "kyc_documents_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;
