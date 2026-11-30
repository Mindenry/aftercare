CREATE TABLE `audit_logs` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36),
	`actor_user_id` varchar(36),
	`action` varchar(80) NOT NULL,
	`entity_type` varchar(60),
	`entity_id` varchar(36),
	`before` json,
	`after` json,
	`request_id` varchar(64),
	`ip` varchar(45),
	`user_agent` varchar(512),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `departments` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`code` varchar(40) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `departments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_departments_org_code` UNIQUE(`organization_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`role_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`invited_by` varchar(36),
	`expires_at` datetime(3) NOT NULL,
	`accepted_at` datetime(3),
	`status` varchar(16) NOT NULL DEFAULT 'PENDING',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `invitations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_invitations_token_hash` UNIQUE(`token_hash`),
	CONSTRAINT `chk_invitations_status` CHECK(`invitations`.`status` IN ('PENDING','ACCEPTED','EXPIRED','REVOKED'))
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Bangkok',
	`currency` varchar(3) NOT NULL DEFAULT 'THB',
	`logo_file_id` varchar(36),
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`settings` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_organizations_slug` UNIQUE(`slug`),
	CONSTRAINT `chk_organizations_status` CHECK(`organizations`.`status` IN ('ACTIVE','SUSPENDED'))
);
--> statement-breakpoint
CREATE TABLE `password_reset_tokens` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `password_reset_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_password_reset_tokens_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` varchar(36) NOT NULL,
	`key` varchar(80) NOT NULL,
	`resource` varchar(40) NOT NULL,
	`action` varchar(40) NOT NULL,
	`description` text,
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_permissions_key` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` varchar(36) NOT NULL,
	`permission_id` varchar(36) NOT NULL,
	CONSTRAINT `pk_role_permissions` PRIMARY KEY(`role_id`,`permission_id`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36),
	`key` varchar(40) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `roles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`ip` varchar(45),
	`user_agent` varchar(512),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`last_seen_at` datetime(3),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sessions_token_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`user_id` varchar(36) NOT NULL,
	`role_id` varchar(36) NOT NULL,
	`assigned_by` varchar(36),
	`assigned_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_user_roles` PRIMARY KEY(`user_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`first_name` varchar(80) NOT NULL,
	`last_name` varchar(80) NOT NULL,
	`phone` varchar(40),
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`is_platform_admin` boolean NOT NULL DEFAULT false,
	`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Bangkok',
	`last_login_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_users_org_email` UNIQUE(`organization_id`,`email`),
	CONSTRAINT `chk_users_status` CHECK(`users`.`status` IN ('ACTIVE','INVITED','SUSPENDED'))
);
--> statement-breakpoint
CREATE TABLE `brands` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`logo_file_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `brands_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_brands_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `files` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`storage_key` varchar(512) NOT NULL,
	`bucket` varchar(120) NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`mime_type` varchar(120) NOT NULL,
	`size_bytes` bigint unsigned NOT NULL,
	`checksum` varchar(64),
	`uploaded_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `files_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_files_bucket_key` UNIQUE(`bucket`,`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `product_categories` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`parent_id` varchar(36),
	`name` varchar(120) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`description` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_product_categories_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `product_documents` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`product_model_id` varchar(36) NOT NULL,
	`file_id` varchar(36) NOT NULL,
	`title` varchar(200) NOT NULL,
	`kind` varchar(20) NOT NULL,
	`visibility` varchar(16) NOT NULL DEFAULT 'INTERNAL',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_product_documents_kind` CHECK(`product_documents`.`kind` IN ('MANUAL','SPEC','DATASHEET')),
	CONSTRAINT `chk_product_documents_visibility` CHECK(`product_documents`.`visibility` IN ('INTERNAL','PUBLIC'))
);
--> statement-breakpoint
CREATE TABLE `product_models` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`brand_id` varchar(36) NOT NULL,
	`category_id` varchar(36),
	`name` varchar(160) NOT NULL,
	`model_code` varchar(60) NOT NULL,
	`description` text,
	`specs` json,
	`image_file_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_models_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_product_models_org_code` UNIQUE(`organization_id`,`model_code`)
);
--> statement-breakpoint
CREATE TABLE `product_registrations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`customer_user_id` varchar(36) NOT NULL,
	`purchase_date` date NOT NULL,
	`dealer_name` varchar(160),
	`invoice_number` varchar(80),
	`status` varchar(16) NOT NULL DEFAULT 'PENDING',
	`registered_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`warranty_start_date` date,
	`warranty_end_date` date,
	`transferred_from_user_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_registrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_product_registrations_status` CHECK(`product_registrations`.`status` IN ('PENDING','ACTIVE','REJECTED','TRANSFERRED'))
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`product_model_id` varchar(36) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`serial_number` varchar(120) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'IN_STOCK',
	`manufactured_at` datetime(3),
	`attributes` json,
	`qr_token` varchar(64) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_products_org_serial` UNIQUE(`organization_id`,`serial_number`),
	CONSTRAINT `uq_products_qr_token` UNIQUE(`qr_token`),
	CONSTRAINT `chk_products_status` CHECK(`products`.`status` IN ('IN_STOCK','SOLD','RETURNED','SCRAPPED'))
);
--> statement-breakpoint
CREATE TABLE `service_contracts` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`customer_user_id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`policy_id` varchar(36),
	`contract_number` varchar(60) NOT NULL,
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`price` decimal(14,2) NOT NULL DEFAULT '0.00',
	`currency` varchar(3) NOT NULL DEFAULT 'THB',
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`terms` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_contracts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_service_contracts_number` UNIQUE(`contract_number`),
	CONSTRAINT `chk_service_contracts_status` CHECK(`service_contracts`.`status` IN ('ACTIVE','EXPIRED','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE `warranty_claims` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`customer_user_id` varchar(36) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'PENDING',
	`claimed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`amount_approved` decimal(14,2) NOT NULL DEFAULT '0.00',
	`currency` varchar(3) NOT NULL DEFAULT 'THB',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `warranty_claims_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_warranty_claims_status` CHECK(`warranty_claims`.`status` IN ('PENDING','APPROVED','REJECTED','PARTIAL'))
);
--> statement-breakpoint
CREATE TABLE `warranty_decisions` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`claim_id` varchar(36) NOT NULL,
	`eligible` boolean NOT NULL,
	`rule_trace` json NOT NULL,
	`reasons` json,
	`decided_by` varchar(36),
	`decided_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `warranty_decisions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `warranty_policies` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`code` varchar(40) NOT NULL,
	`duration_months` int unsigned NOT NULL,
	`start_from` varchar(24) NOT NULL DEFAULT 'PURCHASE_DATE',
	`terms` text,
	`exclusions` json,
	`covers_parts` boolean NOT NULL DEFAULT true,
	`covers_labor` boolean NOT NULL DEFAULT true,
	`max_claims` int unsigned,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `warranty_policies_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_warranty_policies_org_code` UNIQUE(`organization_id`,`code`),
	CONSTRAINT `chk_warranty_policies_start_from` CHECK(`warranty_policies`.`start_from` IN ('PURCHASE_DATE','MANUFACTURE_DATE','REGISTRATION_DATE')),
	CONSTRAINT `chk_warranty_policies_duration` CHECK(`warranty_policies`.`duration_months` > 0)
);
--> statement-breakpoint
CREATE TABLE `warranty_registrations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`product_registration_id` varchar(36) NOT NULL,
	`policy_id` varchar(36) NOT NULL,
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`source` varchar(16) NOT NULL DEFAULT 'AUTO',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `warranty_registrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_warranty_registrations_status` CHECK(`warranty_registrations`.`status` IN ('ACTIVE','EXPIRED','VOID')),
	CONSTRAINT `chk_warranty_registrations_source` CHECK(`warranty_registrations`.`source` IN ('AUTO','MANUAL','EXTENDED'))
);
--> statement-breakpoint
CREATE TABLE `case_attachments` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`file_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `case_attachments_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_case_attachments_case_file` UNIQUE(`case_id`,`file_id`)
);
--> statement-breakpoint
CREATE TABLE `case_comments` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`author_user_id` varchar(36),
	`visibility` varchar(12) NOT NULL DEFAULT 'INTERNAL',
	`body` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `case_comments_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_case_comments_visibility` CHECK(`case_comments`.`visibility` IN ('INTERNAL','CUSTOMER'))
);
--> statement-breakpoint
CREATE TABLE `case_status_history` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`from_status` varchar(24),
	`to_status` varchar(24) NOT NULL,
	`changed_by` varchar(36),
	`reason` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `case_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `repair_diagnoses` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`symptoms` text,
	`findings` text,
	`diagnosis` text,
	`recommended_action` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `repair_diagnoses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `repair_results` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`work_performed` text,
	`root_cause` text,
	`resolution` text,
	`labor_minutes` int unsigned,
	`parts_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `repair_results_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `service_appointments` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`technician_id` varchar(36),
	`start_at` datetime(3) NOT NULL,
	`end_at` datetime(3) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'SCHEDULED',
	`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Bangkok',
	`notes` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_appointments_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_service_appointments_status` CHECK(`service_appointments`.`status` IN ('SCHEDULED','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW'))
);
--> statement-breakpoint
CREATE TABLE `service_cases` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_number` varchar(40) NOT NULL,
	`customer_user_id` varchar(36) NOT NULL,
	`product_id` varchar(36),
	`registration_id` varchar(36),
	`subject` varchar(200) NOT NULL,
	`description` text,
	`category` varchar(24) NOT NULL DEFAULT 'REPAIR',
	`priority` varchar(12) NOT NULL DEFAULT 'MEDIUM',
	`severity` varchar(12),
	`status` varchar(24) NOT NULL DEFAULT 'NEW',
	`source` varchar(12) NOT NULL DEFAULT 'PORTAL',
	`assigned_to` varchar(36),
	`sla_instance_id` varchar(36),
	`first_response_at` datetime(3),
	`resolved_at` datetime(3),
	`closed_at` datetime(3),
	`version` int unsigned NOT NULL DEFAULT 0,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_cases_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_service_cases_org_number` UNIQUE(`organization_id`,`case_number`),
	CONSTRAINT `chk_service_cases_category` CHECK(`service_cases`.`category` IN ('REPAIR','INSTALLATION','MAINTENANCE','INSPECTION','WARRANTY_CLAIM','COMPLAINT','OTHER')),
	CONSTRAINT `chk_service_cases_priority` CHECK(`service_cases`.`priority` IN ('LOW','MEDIUM','HIGH','URGENT')),
	CONSTRAINT `chk_service_cases_severity` CHECK(`service_cases`.`severity` IN ('MINOR','MODERATE','MAJOR','CRITICAL')),
	CONSTRAINT `chk_service_cases_status` CHECK(`service_cases`.`status` IN ('NEW','TRIAGED','APPROVED','IN_PROGRESS','WAITING_FOR_CUSTOMER','WAITING_FOR_PARTS','ESCALATED','RESOLVED','CLOSED','REJECTED','CANCELLED','REOPENED')),
	CONSTRAINT `chk_service_cases_source` CHECK(`service_cases`.`source` IN ('PORTAL','PHONE','EMAIL','WALK_IN'))
);
--> statement-breakpoint
CREATE TABLE `service_feedback` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36),
	`work_order_id` varchar(36),
	`customer_user_id` varchar(36),
	`rating` tinyint unsigned NOT NULL,
	`comment` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_feedback_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_service_feedback_rating` CHECK(`service_feedback`.`rating` BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE `service_reports` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`report_number` varchar(40) NOT NULL,
	`summary` text,
	`work_summary` text,
	`recommendations` text,
	`customer_signature_file_id` varchar(36),
	`pdf_file_id` varchar(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_reports_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_service_reports_work_order` UNIQUE(`work_order_id`),
	CONSTRAINT `uq_service_reports_org_number` UNIQUE(`organization_id`,`report_number`)
);
--> statement-breakpoint
CREATE TABLE `work_order_parts` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`part_id` varchar(36) NOT NULL,
	`quantity` int unsigned NOT NULL DEFAULT 1,
	`reservation_id` varchar(36),
	`unit_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	`status` varchar(16) NOT NULL DEFAULT 'PLANNED',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `work_order_parts_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_work_order_parts_status` CHECK(`work_order_parts`.`status` IN ('PLANNED','RESERVED','CONSUMED','RETURNED')),
	CONSTRAINT `chk_work_order_parts_qty` CHECK(`work_order_parts`.`quantity` > 0)
);
--> statement-breakpoint
CREATE TABLE `work_order_status_history` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`from_status` varchar(24),
	`to_status` varchar(24) NOT NULL,
	`changed_by` varchar(36),
	`reason` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `work_order_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `work_order_tasks` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text,
	`sort_order` int unsigned NOT NULL DEFAULT 0,
	`is_done` boolean NOT NULL DEFAULT false,
	`done_at` datetime(3),
	`done_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `work_order_tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `work_orders` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`wo_number` varchar(40) NOT NULL,
	`case_id` varchar(36),
	`title` varchar(200) NOT NULL,
	`type` varchar(20) NOT NULL DEFAULT 'REPAIR',
	`status` varchar(24) NOT NULL DEFAULT 'DRAFT',
	`priority` varchar(12) NOT NULL DEFAULT 'MEDIUM',
	`description` text,
	`service_address` varchar(255),
	`service_city` varchar(120),
	`service_postal_code` varchar(20),
	`service_lat` decimal(10,7),
	`service_lng` decimal(10,7),
	`technician_id` varchar(36),
	`scheduled_start` datetime(3),
	`scheduled_end` datetime(3),
	`estimated_minutes` int unsigned,
	`actual_minutes` int unsigned,
	`customer_confirmed_at` datetime(3),
	`completed_at` datetime(3),
	`version` int unsigned NOT NULL DEFAULT 0,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `work_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_work_orders_org_number` UNIQUE(`organization_id`,`wo_number`),
	CONSTRAINT `chk_work_orders_type` CHECK(`work_orders`.`type` IN ('REPAIR','INSTALL','MAINTENANCE','INSPECTION')),
	CONSTRAINT `chk_work_orders_status` CHECK(`work_orders`.`status` IN ('DRAFT','READY','ASSIGNED','ACCEPTED','EN_ROUTE','ON_SITE','IN_PROGRESS','PAUSED','PENDING_INSPECTION','FAILED_INSPECTION','REOPENED','COMPLETED','CANCELLED')),
	CONSTRAINT `chk_work_orders_priority` CHECK(`work_orders`.`priority` IN ('LOW','MEDIUM','HIGH','URGENT'))
);
--> statement-breakpoint
CREATE TABLE `certifications` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`technician_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`issuer` varchar(160),
	`issued_at` date,
	`expires_at` date,
	`file_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `certifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `service_territories` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`region` varchar(120),
	`center_lat` decimal(10,7),
	`center_lng` decimal(10,7),
	`radius_km` decimal(8,2),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `service_territories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `skills` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`code` varchar(40) NOT NULL,
	`category` varchar(60),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `skills_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_skills_org_code` UNIQUE(`organization_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `technician_assignments` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36) NOT NULL,
	`technician_id` varchar(36) NOT NULL,
	`assigned_by` varchar(36),
	`assigned_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`method` varchar(12) NOT NULL DEFAULT 'MANUAL',
	`score` decimal(5,2),
	`reasons` json,
	`status` varchar(12) NOT NULL DEFAULT 'ACTIVE',
	CONSTRAINT `technician_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_technician_assignments_method` CHECK(`technician_assignments`.`method` IN ('MANUAL','AUTO')),
	CONSTRAINT `chk_technician_assignments_status` CHECK(`technician_assignments`.`status` IN ('ACTIVE','REPLACED','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE `technician_availability` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`technician_id` varchar(36) NOT NULL,
	`weekday` tinyint unsigned NOT NULL,
	`start_time` time NOT NULL,
	`end_time` time NOT NULL,
	`is_available` boolean NOT NULL DEFAULT true,
	CONSTRAINT `technician_availability_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_technician_availability_weekday` UNIQUE(`technician_id`,`weekday`),
	CONSTRAINT `chk_technician_availability_weekday` CHECK(`technician_availability`.`weekday` BETWEEN 0 AND 6),
	CONSTRAINT `chk_technician_availability_time` CHECK(`technician_availability`.`end_time` > `technician_availability`.`start_time`)
);
--> statement-breakpoint
CREATE TABLE `technician_skills` (
	`technician_id` varchar(36) NOT NULL,
	`skill_id` varchar(36) NOT NULL,
	`level` tinyint unsigned NOT NULL DEFAULT 1,
	`certified_at` date,
	CONSTRAINT `pk_technician_skills` PRIMARY KEY(`technician_id`,`skill_id`),
	CONSTRAINT `chk_technician_skills_level` CHECK(`technician_skills`.`level` BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE `technician_territories` (
	`technician_id` varchar(36) NOT NULL,
	`territory_id` varchar(36) NOT NULL,
	CONSTRAINT `pk_technician_territories` PRIMARY KEY(`technician_id`,`territory_id`)
);
--> statement-breakpoint
CREATE TABLE `technician_time_off` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`technician_id` varchar(36) NOT NULL,
	`start_at` datetime(3) NOT NULL,
	`end_at` datetime(3) NOT NULL,
	`reason` varchar(255),
	`status` varchar(16) NOT NULL DEFAULT 'PENDING',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `technician_time_off_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_technician_time_off_status` CHECK(`technician_time_off`.`status` IN ('PENDING','APPROVED','REJECTED'))
);
--> statement-breakpoint
CREATE TABLE `technicians` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`employee_code` varchar(40) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`phone` varchar(40),
	`level` varchar(16) NOT NULL DEFAULT 'TECHNICIAN',
	`hourly_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	`current_lat` decimal(10,7),
	`current_lng` decimal(10,7),
	`rating` decimal(3,2),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `technicians_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_technicians_user` UNIQUE(`user_id`),
	CONSTRAINT `uq_technicians_org_employee` UNIQUE(`organization_id`,`employee_code`),
	CONSTRAINT `chk_technicians_status` CHECK(`technicians`.`status` IN ('ACTIVE','ON_LEAVE','INACTIVE')),
	CONSTRAINT `chk_technicians_level` CHECK(`technicians`.`level` IN ('JUNIOR','TECHNICIAN','SENIOR','LEAD')),
	CONSTRAINT `chk_technicians_rating` CHECK(`technicians`.`rating` IS NULL OR `technicians`.`rating` BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE TABLE `inventory_balances` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`warehouse_id` varchar(36) NOT NULL,
	`part_id` varchar(36) NOT NULL,
	`quantity_on_hand` int unsigned NOT NULL DEFAULT 0,
	`quantity_reserved` int unsigned NOT NULL DEFAULT 0,
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `inventory_balances_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_inventory_balances_wh_part` UNIQUE(`warehouse_id`,`part_id`),
	CONSTRAINT `chk_inventory_balances_on_hand` CHECK(`inventory_balances`.`quantity_on_hand` >= 0),
	CONSTRAINT `chk_inventory_balances_reserved` CHECK(`inventory_balances`.`quantity_reserved` >= 0 AND `inventory_balances`.`quantity_reserved` <= `inventory_balances`.`quantity_on_hand`)
);
--> statement-breakpoint
CREATE TABLE `inventory_movements` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`warehouse_id` varchar(36) NOT NULL,
	`part_id` varchar(36) NOT NULL,
	`type` varchar(20) NOT NULL,
	`quantity` int NOT NULL,
	`unit_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	`reference_type` varchar(40),
	`reference_id` varchar(36),
	`balance_after` int NOT NULL,
	`note` varchar(255),
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `inventory_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_inventory_movements_type` CHECK(`inventory_movements`.`type` IN ('RECEIPT','ISSUE','RESERVE','RELEASE','CONSUME','RETURN','TRANSFER_OUT','TRANSFER_IN','ADJUSTMENT'))
);
--> statement-breakpoint
CREATE TABLE `inventory_reservations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`warehouse_id` varchar(36) NOT NULL,
	`part_id` varchar(36) NOT NULL,
	`work_order_id` varchar(36),
	`quantity` int unsigned NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'ACTIVE',
	`expires_at` datetime(3),
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`released_at` datetime(3),
	CONSTRAINT `inventory_reservations_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_inventory_reservations_status` CHECK(`inventory_reservations`.`status` IN ('ACTIVE','RELEASED','CONSUMED','EXPIRED')),
	CONSTRAINT `chk_inventory_reservations_qty` CHECK(`inventory_reservations`.`quantity` > 0)
);
--> statement-breakpoint
CREATE TABLE `inventory_transfers` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`from_warehouse_id` varchar(36) NOT NULL,
	`to_warehouse_id` varchar(36) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'DRAFT',
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `inventory_transfers_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_inventory_transfers_status` CHECK(`inventory_transfers`.`status` IN ('DRAFT','IN_TRANSIT','RECEIVED','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE `parts` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`sku` varchar(64) NOT NULL,
	`name` varchar(200) NOT NULL,
	`description` text,
	`category` varchar(80),
	`unit` varchar(20) NOT NULL DEFAULT 'pcs',
	`unit_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	`sale_price` decimal(14,2) NOT NULL DEFAULT '0.00',
	`reorder_point` int unsigned NOT NULL DEFAULT 0,
	`reorder_qty` int unsigned NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`image_file_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `parts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_parts_org_sku` UNIQUE(`organization_id`,`sku`)
);
--> statement-breakpoint
CREATE TABLE `purchase_request_items` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`purchase_request_id` varchar(36) NOT NULL,
	`part_id` varchar(36) NOT NULL,
	`quantity` int unsigned NOT NULL,
	`unit_cost` decimal(14,2) NOT NULL DEFAULT '0.00',
	CONSTRAINT `purchase_request_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_purchase_request_items_qty` CHECK(`purchase_request_items`.`quantity` > 0)
);
--> statement-breakpoint
CREATE TABLE `purchase_requests` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`request_number` varchar(40) NOT NULL,
	`supplier_id` varchar(36),
	`warehouse_id` varchar(36),
	`status` varchar(16) NOT NULL DEFAULT 'DRAFT',
	`requested_by` varchar(36),
	`approved_by` varchar(36),
	`total_amount` decimal(14,2) NOT NULL DEFAULT '0.00',
	`currency` varchar(3) NOT NULL DEFAULT 'THB',
	`needed_by` date,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `purchase_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_purchase_requests_org_number` UNIQUE(`organization_id`,`request_number`),
	CONSTRAINT `chk_purchase_requests_status` CHECK(`purchase_requests`.`status` IN ('DRAFT','SUBMITTED','APPROVED','ORDERED','RECEIVED','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`code` varchar(40) NOT NULL,
	`contact_name` varchar(120),
	`email` varchar(255),
	`phone` varchar(40),
	`address` varchar(255),
	`status` varchar(16) NOT NULL DEFAULT 'ACTIVE',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_suppliers_org_code` UNIQUE(`organization_id`,`code`),
	CONSTRAINT `chk_suppliers_status` CHECK(`suppliers`.`status` IN ('ACTIVE','INACTIVE','BLOCKED'))
);
--> statement-breakpoint
CREATE TABLE `warehouse_locations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`warehouse_id` varchar(36) NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(120) NOT NULL,
	CONSTRAINT `warehouse_locations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_warehouse_locations_code` UNIQUE(`warehouse_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `warehouses` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(160) NOT NULL,
	`address` varchar(255),
	`city` varchar(120),
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `warehouses_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_warehouses_org_code` UNIQUE(`organization_id`,`code`)
);
--> statement-breakpoint
CREATE TABLE `business_calendars` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Bangkok',
	`workdays` json NOT NULL,
	`start_time` time NOT NULL,
	`end_time` time NOT NULL,
	`is_default` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_calendars_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_business_calendars_time` CHECK(`business_calendars`.`end_time` > `business_calendars`.`start_time`)
);
--> statement-breakpoint
CREATE TABLE `business_holidays` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`calendar_id` varchar(36) NOT NULL,
	`holiday_date` date NOT NULL,
	`name` varchar(160) NOT NULL,
	CONSTRAINT `business_holidays_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_business_holidays_calendar_date` UNIQUE(`calendar_id`,`holiday_date`)
);
--> statement-breakpoint
CREATE TABLE `escalation_rules` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`policy_id` varchar(36) NOT NULL,
	`level` tinyint unsigned NOT NULL,
	`trigger_after_minutes` int unsigned NOT NULL,
	`notify_role` varchar(40) NOT NULL,
	`action` varchar(40) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `escalation_rules_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_escalation_rules_policy_level` UNIQUE(`policy_id`,`level`),
	CONSTRAINT `chk_escalation_rules_level` CHECK(`escalation_rules`.`level` >= 1)
);
--> statement-breakpoint
CREATE TABLE `sla_instances` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`policy_id` varchar(36) NOT NULL,
	`response_due_at` datetime(3),
	`resolution_due_at` datetime(3),
	`first_response_at` datetime(3),
	`resolved_at` datetime(3),
	`status` varchar(12) NOT NULL DEFAULT 'ON_TRACK',
	`breached_at` datetime(3),
	`paused_at` datetime(3),
	`paused_minutes` int unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_instances_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sla_instances_case` UNIQUE(`case_id`),
	CONSTRAINT `chk_sla_instances_status` CHECK(`sla_instances`.`status` IN ('ON_TRACK','AT_RISK','BREACHED','MET'))
);
--> statement-breakpoint
CREATE TABLE `sla_policies` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`priority` varchar(12) NOT NULL,
	`response_minutes` int unsigned NOT NULL,
	`resolution_minutes` int unsigned NOT NULL,
	`calendar_id` varchar(36) NOT NULL,
	`applies_to_category` varchar(40),
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sla_policies_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_sla_policies_priority` CHECK(`sla_policies`.`priority` IN ('LOW','MEDIUM','HIGH','URGENT')),
	CONSTRAINT `chk_sla_policies_response` CHECK(`sla_policies`.`response_minutes` > 0),
	CONSTRAINT `chk_sla_policies_resolution` CHECK(`sla_policies`.`resolution_minutes` > 0)
);
--> statement-breakpoint
CREATE TABLE `notification_deliveries` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`notification_id` varchar(36) NOT NULL,
	`channel` varchar(12) NOT NULL,
	`recipient` varchar(255) NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'PENDING',
	`attempts` int unsigned NOT NULL DEFAULT 0,
	`last_error` text,
	`sent_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `notification_deliveries_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_notification_deliveries_notification_channel` UNIQUE(`notification_id`,`channel`),
	CONSTRAINT `chk_notification_deliveries_channel` CHECK(`notification_deliveries`.`channel` IN ('IN_APP','EMAIL','WEBHOOK')),
	CONSTRAINT `chk_notification_deliveries_status` CHECK(`notification_deliveries`.`status` IN ('PENDING','SENT','FAILED'))
);
--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`channel` varchar(12) NOT NULL,
	`type` varchar(60) NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_notification_preferences_user_channel_type` UNIQUE(`user_id`,`channel`,`type`),
	CONSTRAINT `chk_notification_preferences_channel` CHECK(`notification_preferences`.`channel` IN ('IN_APP','EMAIL','WEBHOOK'))
);
--> statement-breakpoint
CREATE TABLE `notification_templates` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`code` varchar(80) NOT NULL,
	`channel` varchar(12) NOT NULL,
	`subject` varchar(200),
	`body` text NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `notification_templates_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_notification_templates_org_code_channel` UNIQUE(`organization_id`,`code`,`channel`),
	CONSTRAINT `chk_notification_templates_channel` CHECK(`notification_templates`.`channel` IN ('IN_APP','EMAIL','WEBHOOK'))
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`type` varchar(60) NOT NULL,
	`title` varchar(200) NOT NULL,
	`body` text,
	`link` varchar(512),
	`read_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `outbox_events` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`aggregate_type` varchar(60) NOT NULL,
	`aggregate_id` varchar(36) NOT NULL,
	`event_type` varchar(80) NOT NULL,
	`payload` json NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'PENDING',
	`attempts` int unsigned NOT NULL DEFAULT 0,
	`available_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`processed_at` datetime(3),
	`last_error` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `outbox_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_outbox_events_status` CHECK(`outbox_events`.`status` IN ('PENDING','PROCESSED','FAILED'))
);
--> statement-breakpoint
CREATE TABLE `webhook_endpoints` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`url` varchar(512) NOT NULL,
	`secret` varchar(255) NOT NULL,
	`events` json NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `webhook_endpoints_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `document_versions` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`document_id` varchar(36) NOT NULL,
	`version` int unsigned NOT NULL,
	`file_id` varchar(36) NOT NULL,
	`changelog` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `document_versions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_document_versions_document_version` UNIQUE(`document_id`,`version`)
);
--> statement-breakpoint
CREATE TABLE `knowledge_articles` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`category_id` varchar(36),
	`product_model_id` varchar(36),
	`title` varchar(200) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`summary` text,
	`body_markdown` mediumtext NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'DRAFT',
	`visibility` varchar(12) NOT NULL DEFAULT 'INTERNAL',
	`version` int unsigned NOT NULL DEFAULT 1,
	`author_id` varchar(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `knowledge_articles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_knowledge_articles_org_slug` UNIQUE(`organization_id`,`slug`),
	CONSTRAINT `chk_knowledge_articles_status` CHECK(`knowledge_articles`.`status` IN ('DRAFT','PUBLISHED','ARCHIVED')),
	CONSTRAINT `chk_knowledge_articles_visibility` CHECK(`knowledge_articles`.`visibility` IN ('INTERNAL','PUBLIC'))
);
--> statement-breakpoint
CREATE TABLE `knowledge_categories` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`parent_id` varchar(36),
	`name` varchar(120) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`description` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `knowledge_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_knowledge_categories_org_slug` UNIQUE(`organization_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `knowledge_documents` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`article_id` varchar(36) NOT NULL,
	`file_id` varchar(36) NOT NULL,
	`title` varchar(200) NOT NULL,
	`kind` varchar(40) NOT NULL DEFAULT 'ATTACHMENT',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `knowledge_documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_evaluations` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`execution_id` varchar(36) NOT NULL,
	`rating` tinyint unsigned,
	`notes` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_evaluations_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_ai_evaluations_rating` CHECK(`ai_evaluations`.`rating` IS NULL OR `ai_evaluations`.`rating` BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE `ai_executions` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`session_id` varchar(36),
	`user_id` varchar(36),
	`model_id` varchar(36),
	`feature` varchar(60) NOT NULL,
	`input_tokens` int unsigned,
	`output_tokens` int unsigned,
	`cost_usd` decimal(10,6),
	`latency_ms` int unsigned,
	`status` varchar(16) NOT NULL DEFAULT 'SUCCESS',
	`prompt_excerpt` text,
	`response_excerpt` text,
	`error` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_executions_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_ai_executions_status` CHECK(`ai_executions`.`status` IN ('SUCCESS','ERROR','CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE `ai_models` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`provider_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`max_tokens` int unsigned,
	`input_cost_per_1k` decimal(12,6),
	`output_cost_per_1k` decimal(12,6),
	`is_default` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_models_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_providers` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`kind` varchar(24) NOT NULL,
	`base_url` varchar(512),
	`credential_ref` varchar(120),
	`is_active` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_providers_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_ai_providers_kind` CHECK(`ai_providers`.`kind` IN ('OPENAI_COMPATIBLE','ANTHROPIC','OTHER'))
);
--> statement-breakpoint
CREATE TABLE `ai_sessions` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`title` varchar(200),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ai_tool_calls` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`execution_id` varchar(36) NOT NULL,
	`tool_name` varchar(120) NOT NULL,
	`arguments` json,
	`result_summary` text,
	`status` varchar(16) NOT NULL DEFAULT 'SUCCESS',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ai_tool_calls_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_ai_tool_calls_status` CHECK(`ai_tool_calls`.`status` IN ('SUCCESS','ERROR','DENIED'))
);
--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `departments` ADD CONSTRAINT `departments_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_invited_by_users_id_fk` FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organizations` ADD CONSTRAINT `organizations_logo_file_id_files_id_fk` FOREIGN KEY (`logo_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `roles` ADD CONSTRAINT `roles_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_assigned_by_users_id_fk` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `brands` ADD CONSTRAINT `brands_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `brands` ADD CONSTRAINT `brands_logo_file_id_files_id_fk` FOREIGN KEY (`logo_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `files` ADD CONSTRAINT `files_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `files` ADD CONSTRAINT `files_uploaded_by_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `product_categories_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_categories` ADD CONSTRAINT `product_categories_parent_id_product_categories_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `product_categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_documents` ADD CONSTRAINT `product_documents_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_documents` ADD CONSTRAINT `product_documents_product_model_id_product_models_id_fk` FOREIGN KEY (`product_model_id`) REFERENCES `product_models`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_documents` ADD CONSTRAINT `product_documents_file_id_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_models` ADD CONSTRAINT `product_models_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_models` ADD CONSTRAINT `product_models_brand_id_brands_id_fk` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_models` ADD CONSTRAINT `product_models_category_id_product_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `product_categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_models` ADD CONSTRAINT `product_models_image_file_id_files_id_fk` FOREIGN KEY (`image_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_registrations` ADD CONSTRAINT `product_registrations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_registrations` ADD CONSTRAINT `product_registrations_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_registrations` ADD CONSTRAINT `product_registrations_customer_user_id_users_id_fk` FOREIGN KEY (`customer_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_registrations` ADD CONSTRAINT `product_registrations_transferred_from_user_id_users_id_fk` FOREIGN KEY (`transferred_from_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_product_model_id_product_models_id_fk` FOREIGN KEY (`product_model_id`) REFERENCES `product_models`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_contracts` ADD CONSTRAINT `service_contracts_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_contracts` ADD CONSTRAINT `service_contracts_customer_user_id_users_id_fk` FOREIGN KEY (`customer_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_contracts` ADD CONSTRAINT `service_contracts_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_contracts` ADD CONSTRAINT `service_contracts_policy_id_warranty_policies_id_fk` FOREIGN KEY (`policy_id`) REFERENCES `warranty_policies`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_claims` ADD CONSTRAINT `warranty_claims_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_claims` ADD CONSTRAINT `warranty_claims_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_claims` ADD CONSTRAINT `warranty_claims_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_claims` ADD CONSTRAINT `warranty_claims_customer_user_id_users_id_fk` FOREIGN KEY (`customer_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_decisions` ADD CONSTRAINT `warranty_decisions_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_decisions` ADD CONSTRAINT `warranty_decisions_claim_id_warranty_claims_id_fk` FOREIGN KEY (`claim_id`) REFERENCES `warranty_claims`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_decisions` ADD CONSTRAINT `warranty_decisions_decided_by_users_id_fk` FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_policies` ADD CONSTRAINT `warranty_policies_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_registrations` ADD CONSTRAINT `warranty_registrations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_registrations` ADD CONSTRAINT `warranty_registrations_policy_id_warranty_policies_id_fk` FOREIGN KEY (`policy_id`) REFERENCES `warranty_policies`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warranty_registrations` ADD CONSTRAINT `fk_warranty_registrations_registration` FOREIGN KEY (`product_registration_id`) REFERENCES `product_registrations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_attachments` ADD CONSTRAINT `case_attachments_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_attachments` ADD CONSTRAINT `case_attachments_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_attachments` ADD CONSTRAINT `case_attachments_file_id_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_comments` ADD CONSTRAINT `case_comments_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_comments` ADD CONSTRAINT `case_comments_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_comments` ADD CONSTRAINT `case_comments_author_user_id_users_id_fk` FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_status_history` ADD CONSTRAINT `case_status_history_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_status_history` ADD CONSTRAINT `case_status_history_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `case_status_history` ADD CONSTRAINT `case_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_diagnoses` ADD CONSTRAINT `repair_diagnoses_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_diagnoses` ADD CONSTRAINT `repair_diagnoses_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_diagnoses` ADD CONSTRAINT `repair_diagnoses_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_results` ADD CONSTRAINT `repair_results_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_results` ADD CONSTRAINT `repair_results_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `repair_results` ADD CONSTRAINT `repair_results_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_appointments` ADD CONSTRAINT `service_appointments_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_appointments` ADD CONSTRAINT `service_appointments_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_appointments` ADD CONSTRAINT `service_appointments_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_appointments` ADD CONSTRAINT `service_appointments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_customer_user_id_users_id_fk` FOREIGN KEY (`customer_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_registration_id_product_registrations_id_fk` FOREIGN KEY (`registration_id`) REFERENCES `product_registrations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_assigned_to_users_id_fk` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_sla_instance_id_sla_instances_id_fk` FOREIGN KEY (`sla_instance_id`) REFERENCES `sla_instances`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_cases` ADD CONSTRAINT `service_cases_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_feedback` ADD CONSTRAINT `service_feedback_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_feedback` ADD CONSTRAINT `service_feedback_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_feedback` ADD CONSTRAINT `service_feedback_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_feedback` ADD CONSTRAINT `service_feedback_customer_user_id_users_id_fk` FOREIGN KEY (`customer_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_reports` ADD CONSTRAINT `service_reports_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_reports` ADD CONSTRAINT `service_reports_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_reports` ADD CONSTRAINT `service_reports_customer_signature_file_id_files_id_fk` FOREIGN KEY (`customer_signature_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_reports` ADD CONSTRAINT `service_reports_pdf_file_id_files_id_fk` FOREIGN KEY (`pdf_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_parts` ADD CONSTRAINT `work_order_parts_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_parts` ADD CONSTRAINT `work_order_parts_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_parts` ADD CONSTRAINT `work_order_parts_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_parts` ADD CONSTRAINT `work_order_parts_reservation_id_inventory_reservations_id_fk` FOREIGN KEY (`reservation_id`) REFERENCES `inventory_reservations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_status_history` ADD CONSTRAINT `work_order_status_history_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_status_history` ADD CONSTRAINT `work_order_status_history_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_status_history` ADD CONSTRAINT `work_order_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_tasks` ADD CONSTRAINT `work_order_tasks_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_tasks` ADD CONSTRAINT `work_order_tasks_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_order_tasks` ADD CONSTRAINT `work_order_tasks_done_by_users_id_fk` FOREIGN KEY (`done_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_orders` ADD CONSTRAINT `work_orders_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_orders` ADD CONSTRAINT `work_orders_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_orders` ADD CONSTRAINT `work_orders_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_orders` ADD CONSTRAINT `work_orders_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `certifications` ADD CONSTRAINT `certifications_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `certifications` ADD CONSTRAINT `certifications_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `certifications` ADD CONSTRAINT `certifications_file_id_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `service_territories` ADD CONSTRAINT `service_territories_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skills` ADD CONSTRAINT `skills_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_assignments` ADD CONSTRAINT `technician_assignments_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_assignments` ADD CONSTRAINT `technician_assignments_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_assignments` ADD CONSTRAINT `technician_assignments_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_assignments` ADD CONSTRAINT `technician_assignments_assigned_by_users_id_fk` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_availability` ADD CONSTRAINT `technician_availability_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_availability` ADD CONSTRAINT `technician_availability_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_skills` ADD CONSTRAINT `technician_skills_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_skills` ADD CONSTRAINT `technician_skills_skill_id_skills_id_fk` FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_territories` ADD CONSTRAINT `technician_territories_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_territories` ADD CONSTRAINT `technician_territories_territory_id_service_territories_id_fk` FOREIGN KEY (`territory_id`) REFERENCES `service_territories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_time_off` ADD CONSTRAINT `technician_time_off_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technician_time_off` ADD CONSTRAINT `technician_time_off_technician_id_technicians_id_fk` FOREIGN KEY (`technician_id`) REFERENCES `technicians`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technicians` ADD CONSTRAINT `technicians_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `technicians` ADD CONSTRAINT `technicians_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_balances` ADD CONSTRAINT `inventory_balances_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_balances` ADD CONSTRAINT `inventory_balances_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_balances` ADD CONSTRAINT `inventory_balances_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_reservations` ADD CONSTRAINT `inventory_reservations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_reservations` ADD CONSTRAINT `inventory_reservations_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_reservations` ADD CONSTRAINT `inventory_reservations_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_reservations` ADD CONSTRAINT `inventory_reservations_work_order_id_work_orders_id_fk` FOREIGN KEY (`work_order_id`) REFERENCES `work_orders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_reservations` ADD CONSTRAINT `inventory_reservations_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_transfers` ADD CONSTRAINT `inventory_transfers_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_transfers` ADD CONSTRAINT `inventory_transfers_from_warehouse_id_warehouses_id_fk` FOREIGN KEY (`from_warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_transfers` ADD CONSTRAINT `inventory_transfers_to_warehouse_id_warehouses_id_fk` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_transfers` ADD CONSTRAINT `inventory_transfers_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `parts` ADD CONSTRAINT `parts_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `parts` ADD CONSTRAINT `parts_image_file_id_files_id_fk` FOREIGN KEY (`image_file_id`) REFERENCES `files`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `purchase_request_items_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `purchase_request_items_part_id_parts_id_fk` FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_request_items` ADD CONSTRAINT `fk_purchase_request_items_request` FOREIGN KEY (`purchase_request_id`) REFERENCES `purchase_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_requested_by_users_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_requests` ADD CONSTRAINT `purchase_requests_approved_by_users_id_fk` FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `suppliers` ADD CONSTRAINT `suppliers_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_locations` ADD CONSTRAINT `warehouse_locations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_locations` ADD CONSTRAINT `warehouse_locations_warehouse_id_warehouses_id_fk` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_calendars` ADD CONSTRAINT `business_calendars_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_holidays` ADD CONSTRAINT `business_holidays_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `business_holidays` ADD CONSTRAINT `business_holidays_calendar_id_business_calendars_id_fk` FOREIGN KEY (`calendar_id`) REFERENCES `business_calendars`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `escalation_rules` ADD CONSTRAINT `escalation_rules_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `escalation_rules` ADD CONSTRAINT `escalation_rules_policy_id_sla_policies_id_fk` FOREIGN KEY (`policy_id`) REFERENCES `sla_policies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `sla_instances_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `sla_instances_case_id_service_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `service_cases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_instances` ADD CONSTRAINT `sla_instances_policy_id_sla_policies_id_fk` FOREIGN KEY (`policy_id`) REFERENCES `sla_policies`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_policies` ADD CONSTRAINT `sla_policies_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sla_policies` ADD CONSTRAINT `sla_policies_calendar_id_business_calendars_id_fk` FOREIGN KEY (`calendar_id`) REFERENCES `business_calendars`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_templates` ADD CONSTRAINT `notification_templates_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `outbox_events` ADD CONSTRAINT `outbox_events_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `webhook_endpoints` ADD CONSTRAINT `webhook_endpoints_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_versions` ADD CONSTRAINT `document_versions_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_versions` ADD CONSTRAINT `document_versions_document_id_knowledge_documents_id_fk` FOREIGN KEY (`document_id`) REFERENCES `knowledge_documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_versions` ADD CONSTRAINT `document_versions_file_id_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_versions` ADD CONSTRAINT `document_versions_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_category_id_knowledge_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `knowledge_categories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_product_model_id_product_models_id_fk` FOREIGN KEY (`product_model_id`) REFERENCES `product_models`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_categories` ADD CONSTRAINT `knowledge_categories_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_categories` ADD CONSTRAINT `knowledge_categories_parent_id_knowledge_categories_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `knowledge_categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_documents` ADD CONSTRAINT `knowledge_documents_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_documents` ADD CONSTRAINT `knowledge_documents_article_id_knowledge_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `knowledge_articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `knowledge_documents` ADD CONSTRAINT `knowledge_documents_file_id_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_evaluations` ADD CONSTRAINT `ai_evaluations_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_evaluations` ADD CONSTRAINT `ai_evaluations_execution_id_ai_executions_id_fk` FOREIGN KEY (`execution_id`) REFERENCES `ai_executions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_evaluations` ADD CONSTRAINT `ai_evaluations_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_executions` ADD CONSTRAINT `ai_executions_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_executions` ADD CONSTRAINT `ai_executions_session_id_ai_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `ai_sessions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_executions` ADD CONSTRAINT `ai_executions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_executions` ADD CONSTRAINT `ai_executions_model_id_ai_models_id_fk` FOREIGN KEY (`model_id`) REFERENCES `ai_models`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_models` ADD CONSTRAINT `ai_models_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_models` ADD CONSTRAINT `ai_models_provider_id_ai_providers_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `ai_providers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD CONSTRAINT `ai_providers_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_sessions` ADD CONSTRAINT `ai_sessions_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_sessions` ADD CONSTRAINT `ai_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_tool_calls` ADD CONSTRAINT `ai_tool_calls_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_tool_calls` ADD CONSTRAINT `ai_tool_calls_execution_id_ai_executions_id_fk` FOREIGN KEY (`execution_id`) REFERENCES `ai_executions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_audit_logs_org_created` ON `audit_logs` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_org_entity` ON `audit_logs` (`organization_id`,`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_actor` ON `audit_logs` (`actor_user_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_action` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE INDEX `idx_departments_org_name` ON `departments` (`organization_id`,`name`);--> statement-breakpoint
CREATE INDEX `idx_invitations_org_email` ON `invitations` (`organization_id`,`email`);--> statement-breakpoint
CREATE INDEX `idx_invitations_org_status` ON `invitations` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_organizations_status` ON `organizations` (`status`);--> statement-breakpoint
CREATE INDEX `idx_password_reset_tokens_user` ON `password_reset_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_permissions_resource` ON `permissions` (`resource`);--> statement-breakpoint
CREATE INDEX `idx_role_permissions_permission` ON `role_permissions` (`permission_id`);--> statement-breakpoint
CREATE INDEX `idx_roles_org_key` ON `roles` (`organization_id`,`key`);--> statement-breakpoint
CREATE INDEX `idx_roles_is_system` ON `roles` (`is_system`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_sessions_expires` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_user_roles_role` ON `user_roles` (`role_id`);--> statement-breakpoint
CREATE INDEX `idx_users_org_status` ON `users` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_users_org_created` ON `users` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_files_org_created` ON `files` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_product_categories_parent` ON `product_categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `idx_product_documents_model` ON `product_documents` (`product_model_id`);--> statement-breakpoint
CREATE INDEX `idx_product_models_org_brand` ON `product_models` (`organization_id`,`brand_id`);--> statement-breakpoint
CREATE INDEX `idx_product_models_category` ON `product_models` (`category_id`);--> statement-breakpoint
CREATE INDEX `idx_product_registrations_org_customer` ON `product_registrations` (`organization_id`,`customer_user_id`);--> statement-breakpoint
CREATE INDEX `idx_product_registrations_org_status` ON `product_registrations` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_product_registrations_product` ON `product_registrations` (`product_id`);--> statement-breakpoint
CREATE INDEX `idx_product_registrations_end` ON `product_registrations` (`organization_id`,`warranty_end_date`);--> statement-breakpoint
CREATE INDEX `idx_products_org_status` ON `products` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_products_org_model` ON `products` (`organization_id`,`product_model_id`);--> statement-breakpoint
CREATE INDEX `idx_products_org_created` ON `products` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_service_contracts_org_customer` ON `service_contracts` (`organization_id`,`customer_user_id`);--> statement-breakpoint
CREATE INDEX `idx_service_contracts_org_status` ON `service_contracts` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_service_contracts_org_end` ON `service_contracts` (`organization_id`,`end_date`);--> statement-breakpoint
CREATE INDEX `idx_warranty_claims_org_status` ON `warranty_claims` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_warranty_claims_case` ON `warranty_claims` (`case_id`);--> statement-breakpoint
CREATE INDEX `idx_warranty_claims_org_customer` ON `warranty_claims` (`organization_id`,`customer_user_id`);--> statement-breakpoint
CREATE INDEX `idx_warranty_claims_org_claimed` ON `warranty_claims` (`organization_id`,`claimed_at`);--> statement-breakpoint
CREATE INDEX `idx_warranty_decisions_claim` ON `warranty_decisions` (`claim_id`);--> statement-breakpoint
CREATE INDEX `idx_warranty_decisions_org_decided` ON `warranty_decisions` (`organization_id`,`decided_at`);--> statement-breakpoint
CREATE INDEX `idx_warranty_policies_org_active` ON `warranty_policies` (`organization_id`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_warranty_registrations_org_status` ON `warranty_registrations` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_warranty_registrations_org_end` ON `warranty_registrations` (`organization_id`,`end_date`);--> statement-breakpoint
CREATE INDEX `idx_warranty_registrations_registration` ON `warranty_registrations` (`product_registration_id`);--> statement-breakpoint
CREATE INDEX `idx_warranty_registrations_policy` ON `warranty_registrations` (`policy_id`);--> statement-breakpoint
CREATE INDEX `idx_case_attachments_file` ON `case_attachments` (`file_id`);--> statement-breakpoint
CREATE INDEX `idx_case_comments_case_created` ON `case_comments` (`case_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_case_status_history_case_created` ON `case_status_history` (`case_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_case_status_history_org_created` ON `case_status_history` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_repair_diagnoses_wo` ON `repair_diagnoses` (`work_order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_repair_results_wo` ON `repair_results` (`work_order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_service_appointments_tech_start` ON `service_appointments` (`technician_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `idx_service_appointments_wo` ON `service_appointments` (`work_order_id`);--> statement-breakpoint
CREATE INDEX `idx_service_appointments_org_status` ON `service_appointments` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_org_status` ON `service_cases` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_org_created` ON `service_cases` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_org_customer` ON `service_cases` (`organization_id`,`customer_user_id`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_org_assignee` ON `service_cases` (`organization_id`,`assigned_to`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_org_priority` ON `service_cases` (`organization_id`,`priority`);--> statement-breakpoint
CREATE INDEX `idx_service_cases_sla` ON `service_cases` (`sla_instance_id`);--> statement-breakpoint
CREATE INDEX `idx_service_feedback_org_created` ON `service_feedback` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_service_feedback_wo` ON `service_feedback` (`work_order_id`);--> statement-breakpoint
CREATE INDEX `idx_service_reports_org_published` ON `service_reports` (`organization_id`,`published_at`);--> statement-breakpoint
CREATE INDEX `idx_work_order_parts_wo` ON `work_order_parts` (`work_order_id`);--> statement-breakpoint
CREATE INDEX `idx_work_order_parts_part` ON `work_order_parts` (`part_id`);--> statement-breakpoint
CREATE INDEX `idx_work_order_parts_reservation` ON `work_order_parts` (`reservation_id`);--> statement-breakpoint
CREATE INDEX `idx_wo_status_history_wo_created` ON `work_order_status_history` (`work_order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_wo_status_history_org_created` ON `work_order_status_history` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_work_order_tasks_wo` ON `work_order_tasks` (`work_order_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_work_orders_org_status` ON `work_orders` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_work_orders_org_scheduled` ON `work_orders` (`organization_id`,`scheduled_start`);--> statement-breakpoint
CREATE INDEX `idx_work_orders_org_technician` ON `work_orders` (`organization_id`,`technician_id`);--> statement-breakpoint
CREATE INDEX `idx_work_orders_case` ON `work_orders` (`case_id`);--> statement-breakpoint
CREATE INDEX `idx_work_orders_org_created` ON `work_orders` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_certifications_tech` ON `certifications` (`technician_id`);--> statement-breakpoint
CREATE INDEX `idx_certifications_org_expires` ON `certifications` (`organization_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_service_territories_org_name` ON `service_territories` (`organization_id`,`name`);--> statement-breakpoint
CREATE INDEX `idx_skills_org_category` ON `skills` (`organization_id`,`category`);--> statement-breakpoint
CREATE INDEX `idx_technician_assignments_wo` ON `technician_assignments` (`work_order_id`);--> statement-breakpoint
CREATE INDEX `idx_technician_assignments_tech` ON `technician_assignments` (`technician_id`);--> statement-breakpoint
CREATE INDEX `idx_technician_assignments_org_status` ON `technician_assignments` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_technician_skills_skill` ON `technician_skills` (`skill_id`);--> statement-breakpoint
CREATE INDEX `idx_technician_territories_territory` ON `technician_territories` (`territory_id`);--> statement-breakpoint
CREATE INDEX `idx_technician_time_off_tech_start` ON `technician_time_off` (`technician_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `idx_technician_time_off_org_status` ON `technician_time_off` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_technicians_org_status` ON `technicians` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_inventory_balances_org_part` ON `inventory_balances` (`organization_id`,`part_id`);--> statement-breakpoint
CREATE INDEX `idx_inventory_movements_org_part_created` ON `inventory_movements` (`organization_id`,`part_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_inventory_movements_org_wh_created` ON `inventory_movements` (`organization_id`,`warehouse_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_inventory_movements_reference` ON `inventory_movements` (`reference_type`,`reference_id`);--> statement-breakpoint
CREATE INDEX `idx_inventory_reservations_org_status_expires` ON `inventory_reservations` (`organization_id`,`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_inventory_reservations_wo` ON `inventory_reservations` (`work_order_id`);--> statement-breakpoint
CREATE INDEX `idx_inventory_reservations_part` ON `inventory_reservations` (`part_id`);--> statement-breakpoint
CREATE INDEX `idx_inventory_transfers_org_status` ON `inventory_transfers` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_inventory_transfers_org_created` ON `inventory_transfers` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_parts_org_category` ON `parts` (`organization_id`,`category`);--> statement-breakpoint
CREATE INDEX `idx_parts_org_active` ON `parts` (`organization_id`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_purchase_request_items_request` ON `purchase_request_items` (`purchase_request_id`);--> statement-breakpoint
CREATE INDEX `idx_purchase_request_items_part` ON `purchase_request_items` (`part_id`);--> statement-breakpoint
CREATE INDEX `idx_purchase_requests_org_status` ON `purchase_requests` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_purchase_requests_org_created` ON `purchase_requests` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_suppliers_org_status` ON `suppliers` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_warehouse_locations_org` ON `warehouse_locations` (`organization_id`);--> statement-breakpoint
CREATE INDEX `idx_warehouses_org_active` ON `warehouses` (`organization_id`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_business_calendars_org_default` ON `business_calendars` (`organization_id`,`is_default`);--> statement-breakpoint
CREATE INDEX `idx_business_holidays_org_date` ON `business_holidays` (`organization_id`,`holiday_date`);--> statement-breakpoint
CREATE INDEX `idx_escalation_rules_org` ON `escalation_rules` (`organization_id`);--> statement-breakpoint
CREATE INDEX `idx_sla_instances_org_status` ON `sla_instances` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_sla_instances_org_resolution_due` ON `sla_instances` (`organization_id`,`resolution_due_at`);--> statement-breakpoint
CREATE INDEX `idx_sla_instances_policy` ON `sla_instances` (`policy_id`);--> statement-breakpoint
CREATE INDEX `idx_sla_policies_org_priority_active` ON `sla_policies` (`organization_id`,`priority`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_sla_policies_calendar` ON `sla_policies` (`calendar_id`);--> statement-breakpoint
CREATE INDEX `idx_notification_deliveries_org_status` ON `notification_deliveries` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_notifications_user_read` ON `notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `idx_notifications_org_created` ON `notifications` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_notifications_org_type` ON `notifications` (`organization_id`,`type`);--> statement-breakpoint
CREATE INDEX `idx_outbox_events_status_available` ON `outbox_events` (`status`,`available_at`);--> statement-breakpoint
CREATE INDEX `idx_outbox_events_org_event` ON `outbox_events` (`organization_id`,`event_type`);--> statement-breakpoint
CREATE INDEX `idx_outbox_events_aggregate` ON `outbox_events` (`aggregate_type`,`aggregate_id`);--> statement-breakpoint
CREATE INDEX `idx_webhook_endpoints_org_active` ON `webhook_endpoints` (`organization_id`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_document_versions_org_created` ON `document_versions` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_articles_org_status` ON `knowledge_articles` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_articles_org_visibility` ON `knowledge_articles` (`organization_id`,`visibility`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_articles_category` ON `knowledge_articles` (`category_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_articles_model` ON `knowledge_articles` (`product_model_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_articles_org_published` ON `knowledge_articles` (`organization_id`,`published_at`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_categories_parent` ON `knowledge_categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_documents_article` ON `knowledge_documents` (`article_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_documents_file` ON `knowledge_documents` (`file_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_evaluations_execution` ON `ai_evaluations` (`execution_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_executions_org_created` ON `ai_executions` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ai_executions_org_feature` ON `ai_executions` (`organization_id`,`feature`);--> statement-breakpoint
CREATE INDEX `idx_ai_executions_session` ON `ai_executions` (`session_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_executions_status` ON `ai_executions` (`status`);--> statement-breakpoint
CREATE INDEX `idx_ai_models_org_provider` ON `ai_models` (`organization_id`,`provider_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_models_provider` ON `ai_models` (`provider_id`);--> statement-breakpoint
CREATE INDEX `idx_ai_providers_org_active` ON `ai_providers` (`organization_id`,`is_active`);--> statement-breakpoint
CREATE INDEX `idx_ai_sessions_org_user` ON `ai_sessions` (`organization_id`,`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ai_tool_calls_execution` ON `ai_tool_calls` (`execution_id`);