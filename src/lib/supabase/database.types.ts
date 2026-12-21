export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_type: string
          after_json: Json | null
          before_json: Json | null
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          ip_address: string | null
          org_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_type: string
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: never
          ip_address?: string | null
          org_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_type?: string
          after_json?: Json | null
          before_json?: Json | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: never
          ip_address?: string | null
          org_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_credentials: {
        Row: {
          connection_id: string
          encrypted_blob: string
          key_version: string
          org_id: string
          token_expires_at: string | null
          updated_at: string
          wrapped_dek: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          encrypted_blob: string
          key_version?: string
          org_id: string
          token_expires_at?: string | null
          updated_at?: string
          wrapped_dek: string
        }
        Update: {
          connection_id?: string
          encrypted_blob?: string
          key_version?: string
          org_id?: string
          token_expires_at?: string | null
          updated_at?: string
          wrapped_dek?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_credentials_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_credentials_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connections: {
        Row: {
          auth_failed_since: string | null
          connector_id: string
          consecutive_failures: number
          created_at: string
          created_by: string | null
          display_name: string
          id: string
          last_sync_at: string | null
          last_sync_status: string | null
          metadata_json: NonNullable<Json>
          org_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_failed_since?: string | null
          connector_id: string
          consecutive_failures?: number
          created_at?: string
          created_by?: string | null
          display_name: string
          id?: string
          last_sync_at?: string | null
          last_sync_status?: string | null
          metadata_json?: NonNullable<Json>
          org_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          auth_failed_since?: string | null
          connector_id?: string
          consecutive_failures?: number
          created_at?: string
          created_by?: string | null
          display_name?: string
          id?: string
          last_sync_at?: string | null
          last_sync_status?: string | null
          metadata_json?: NonNullable<Json>
          org_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "connections_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "connectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connectors: {
        Row: {
          availability: string
          capabilities_json: NonNullable<Json>
          created_at: string
          id: string
          name_ar: string
          name_en: string
          rate_limit_per_min: number | null
          supports_incremental_sync: boolean
          supports_oauth: boolean
          supports_webhooks: boolean
        }
        ComputedFields: never
        Insert: {
          availability: string
          capabilities_json?: NonNullable<Json>
          created_at?: string
          id: string
          name_ar: string
          name_en: string
          rate_limit_per_min?: number | null
          supports_incremental_sync?: boolean
          supports_oauth?: boolean
          supports_webhooks?: boolean
        }
        Update: {
          availability?: string
          capabilities_json?: NonNullable<Json>
          created_at?: string
          id?: string
          name_ar?: string
          name_en?: string
          rate_limit_per_min?: number | null
          supports_incremental_sync?: boolean
          supports_oauth?: boolean
          supports_webhooks?: boolean
        }
        Relationships: []
      }
      customer_contacts: {
        Row: {
          created_at: string
          customer_id: string
          do_not_auto_contact: boolean
          email: string | null
          full_name: string
          id: string
          is_primary: boolean
          opt_in_at: string | null
          opt_in_source: string | null
          org_id: string
          phone_e164: string | null
          preferred_channel: string
          preferred_locale: string
          role_title: string
          updated_at: string
          whatsapp_opt_in: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          do_not_auto_contact?: boolean
          email?: string | null
          full_name: string
          id?: string
          is_primary?: boolean
          opt_in_at?: string | null
          opt_in_source?: string | null
          org_id: string
          phone_e164?: string | null
          preferred_channel?: string
          preferred_locale?: string
          role_title?: string
          updated_at?: string
          whatsapp_opt_in?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          do_not_auto_contact?: boolean
          email?: string | null
          full_name?: string
          id?: string
          is_primary?: boolean
          opt_in_at?: string | null
          opt_in_source?: string | null
          org_id?: string
          phone_e164?: string | null
          preferred_channel?: string
          preferred_locale?: string
          role_title?: string
          updated_at?: string
          whatsapp_opt_in?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          assigned_to: string | null
          connection_id: string | null
          cr_number: string | null
          created_at: string
          credit_limit: number | null
          default_terms_days: number
          deleted_at: string | null
          external_id: string | null
          id: string
          internal_notes: string | null
          legal_name: string
          merged_into_customer_id: string | null
          normalized_name: string
          org_id: string
          risk_tag: string
          tax_number: string | null
          trade_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          connection_id?: string | null
          cr_number?: string | null
          created_at?: string
          credit_limit?: number | null
          default_terms_days?: number
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          internal_notes?: string | null
          legal_name: string
          merged_into_customer_id?: string | null
          normalized_name: string
          org_id: string
          risk_tag?: string
          tax_number?: string | null
          trade_name?: string | null
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          connection_id?: string | null
          cr_number?: string | null
          created_at?: string
          credit_limit?: number | null
          default_terms_days?: number
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          internal_notes?: string | null
          legal_name?: string
          merged_into_customer_id?: string | null
          normalized_name?: string
          org_id?: string
          risk_tag?: string
          tax_number?: string | null
          trade_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_merged_into_customer_id_fkey"
            columns: ["merged_into_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_requests: {
        Row: {
          accounting_system: string
          company_name: string
          created_at: string
          email: string
          full_name: string
          id: string
          monthly_credit_sales_sar: string | null
          monthly_invoices_band: string
          pdpl_consent: boolean
          phone_e164: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          accounting_system: string
          company_name: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          monthly_credit_sales_sar?: string | null
          monthly_invoices_band: string
          pdpl_consent: boolean
          phone_e164?: string | null
          status?: string
        }
        Update: {
          accounting_system?: string
          company_name?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          monthly_credit_sales_sar?: string | null
          monthly_invoices_band?: string
          pdpl_consent?: boolean
          phone_e164?: string | null
          status?: string
        }
        Relationships: []
      }
      disputes: {
        Row: {
          attachment_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          disputed_amount: number
          id: string
          invoice_id: string
          org_id: string
          owner_id: string | null
          pause_mode: string
          reason_code: string
          resolved_at: string | null
          status: string
          target_resolution_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          disputed_amount: number
          id?: string
          invoice_id: string
          org_id: string
          owner_id?: string | null
          pause_mode?: string
          reason_code: string
          resolved_at?: string | null
          status?: string
          target_resolution_date?: string | null
          updated_at?: string
        }
        Update: {
          attachment_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          disputed_amount?: number
          id?: string
          invoice_id?: string
          org_id?: string
          owner_id?: string | null
          pause_mode?: string
          reason_code?: string
          resolved_at?: string | null
          status?: string
          target_resolution_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disputes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          assigned_to: string | null
          attachment_url: string | null
          balance: number | null
          branch_name: string | null
          collection_stage: string
          connection_id: string | null
          contract_ref: string | null
          created_at: string
          created_by: string | null
          credited_amount: number
          currency: string
          customer_id: string
          customer_name_snapshot: string
          customer_vat_snapshot: string | null
          dedupe_fingerprint: string | null
          deleted_at: string | null
          dispute_flag: boolean
          due_date: string
          exchange_rate: number
          external_id: string | null
          external_number: string
          id: string
          imported_at: string
          internal_notes: string | null
          issue_date: string
          last_synced_at: string | null
          next_action_date: string | null
          org_id: string
          paid_amount: number
          paid_at: string | null
          payload_hash: string | null
          payment_terms_days: number | null
          po_number: string | null
          priority: string
          raw_payload: Json | null
          reminders_paused_until: string | null
          salesperson: string | null
          source_type: string
          source_updated_at: string | null
          status: string
          subtotal: number
          supply_date: string | null
          tax_total: number
          total: number
          updated_at: string
          void_reason: string | null
          zatca_qr_raw: string | null
          zatca_uuid: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          attachment_url?: string | null
          balance?: never
          branch_name?: string | null
          collection_stage?: string
          connection_id?: string | null
          contract_ref?: string | null
          created_at?: string
          created_by?: string | null
          credited_amount?: number
          currency?: string
          customer_id: string
          customer_name_snapshot: string
          customer_vat_snapshot?: string | null
          dedupe_fingerprint?: string | null
          deleted_at?: string | null
          dispute_flag?: boolean
          due_date: string
          exchange_rate?: number
          external_id?: string | null
          external_number: string
          id?: string
          imported_at?: string
          internal_notes?: string | null
          issue_date: string
          last_synced_at?: string | null
          next_action_date?: string | null
          org_id: string
          paid_amount?: number
          paid_at?: string | null
          payload_hash?: string | null
          payment_terms_days?: number | null
          po_number?: string | null
          priority?: string
          raw_payload?: Json | null
          reminders_paused_until?: string | null
          salesperson?: string | null
          source_type?: string
          source_updated_at?: string | null
          status?: string
          subtotal?: number
          supply_date?: string | null
          tax_total?: number
          total: number
          updated_at?: string
          void_reason?: string | null
          zatca_qr_raw?: string | null
          zatca_uuid?: string | null
        }
        Update: {
          assigned_to?: string | null
          attachment_url?: string | null
          balance?: never
          branch_name?: string | null
          collection_stage?: string
          connection_id?: string | null
          contract_ref?: string | null
          created_at?: string
          created_by?: string | null
          credited_amount?: number
          currency?: string
          customer_id?: string
          customer_name_snapshot?: string
          customer_vat_snapshot?: string | null
          dedupe_fingerprint?: string | null
          deleted_at?: string | null
          dispute_flag?: boolean
          due_date?: string
          exchange_rate?: number
          external_id?: string | null
          external_number?: string
          id?: string
          imported_at?: string
          internal_notes?: string | null
          issue_date?: string
          last_synced_at?: string | null
          next_action_date?: string | null
          org_id?: string
          paid_amount?: number
          paid_at?: string | null
          payload_hash?: string | null
          payment_terms_days?: number | null
          po_number?: string | null
          priority?: string
          raw_payload?: Json | null
          reminders_paused_until?: string | null
          salesperson?: string | null
          source_type?: string
          source_updated_at?: string | null
          status?: string
          subtotal?: number
          supply_date?: string | null
          tax_total?: number
          total?: number
          updated_at?: string
          void_reason?: string | null
          zatca_qr_raw?: string | null
          zatca_uuid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          key_hash: string
          key_prefix: string
          label: string
          last_used_at: string | null
          org_id: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          label: string
          last_used_at?: string | null
          org_id: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          label?: string
          last_used_at?: string | null
          org_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "org_api_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          org_id: string
          role: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          org_id: string
          role: string
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          org_id?: string
          role?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_memberships: {
        Row: {
          branch_scope: string[] | null
          created_at: string
          id: string
          org_id: string
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_scope?: string[] | null
          created_at?: string
          id?: string
          org_id: string
          role: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          branch_scope?: string[] | null
          created_at?: string
          id?: string
          org_id?: string
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      org_whatsapp_channels: {
        Row: {
          created_at: string
          display_phone_label: string
          encrypted_token_blob: string
          id: string
          key_version: string
          org_id: string
          phone_number_id: string
          status: string
          updated_at: string
          updated_by: string | null
          waba_id: string | null
          wrapped_dek: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_phone_label: string
          encrypted_token_blob: string
          id?: string
          key_version?: string
          org_id: string
          phone_number_id: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          waba_id?: string | null
          wrapped_dek: string
        }
        Update: {
          created_at?: string
          display_phone_label?: string
          encrypted_token_blob?: string
          id?: string
          key_version?: string
          org_id?: string
          phone_number_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          waba_id?: string | null
          wrapped_dek?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_whatsapp_channels_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          city: string | null
          cr_number: string | null
          created_at: string
          currency: string
          default_locale: string
          default_tone: string
          id: string
          is_accounting_firm: boolean
          name_ar: string
          name_en: string | null
          parent_firm_org_id: string | null
          send_window_end: string
          send_window_start: string
          status: string
          timezone: string
          updated_at: string
          vat_number: string | null
          working_days: number[]
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          cr_number?: string | null
          created_at?: string
          currency?: string
          default_locale?: string
          default_tone?: string
          id?: string
          is_accounting_firm?: boolean
          name_ar: string
          name_en?: string | null
          parent_firm_org_id?: string | null
          send_window_end?: string
          send_window_start?: string
          status?: string
          timezone?: string
          updated_at?: string
          vat_number?: string | null
          working_days?: number[]
        }
        Update: {
          city?: string | null
          cr_number?: string | null
          created_at?: string
          currency?: string
          default_locale?: string
          default_tone?: string
          id?: string
          is_accounting_firm?: boolean
          name_ar?: string
          name_en?: string | null
          parent_firm_org_id?: string | null
          send_window_end?: string
          send_window_start?: string
          status?: string
          timezone?: string
          updated_at?: string
          vat_number?: string | null
          working_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "organizations_parent_firm_org_id_fkey"
            columns: ["parent_firm_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_allocations: {
        Row: {
          allocated_amount: number
          created_at: string
          id: string
          invoice_id: string
          org_id: string
          payment_id: string
        }
        ComputedFields: never
        Insert: {
          allocated_amount: number
          created_at?: string
          id?: string
          invoice_id: string
          org_id: string
          payment_id: string
        }
        Update: {
          allocated_amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          org_id?: string
          payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_allocations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_promises: {
        Row: {
          channel: string
          contact_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          evaluated_at: string | null
          grace_hours: number
          id: string
          max_reschedules: number
          notes: string | null
          org_id: string
          promised_amount: number
          promised_date: string
          reschedule_count: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          evaluated_at?: string | null
          grace_hours?: number
          id?: string
          max_reschedules?: number
          notes?: string | null
          org_id: string
          promised_amount: number
          promised_date: string
          reschedule_count?: number
          status?: string
          updated_at?: string
        }
        Update: {
          channel?: string
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          evaluated_at?: string | null
          grace_hours?: number
          id?: string
          max_reschedules?: number
          notes?: string | null
          org_id?: string
          promised_amount?: number
          promised_date?: string
          reschedule_count?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_promises_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "customer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_promises_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_promises_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_promises_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          connection_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          external_id: string | null
          id: string
          match_status: string
          matched_at: string | null
          method: string
          notes: string | null
          org_id: string
          payment_date: string
          reference_no: string | null
          reversal_reason: string | null
          reversed_payment_id: string | null
          unallocated_amount: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          external_id?: string | null
          id?: string
          match_status?: string
          matched_at?: string | null
          method?: string
          notes?: string | null
          org_id: string
          payment_date: string
          reference_no?: string | null
          reversal_reason?: string | null
          reversed_payment_id?: string | null
          unallocated_amount?: number
        }
        Update: {
          amount?: number
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          external_id?: string | null
          id?: string
          match_status?: string
          matched_at?: string | null
          method?: string
          notes?: string | null
          org_id?: string
          payment_date?: string
          reference_no?: string | null
          reversal_reason?: string | null
          reversed_payment_id?: string | null
          unallocated_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_reversed_payment_id_fkey"
            columns: ["reversed_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          features_json: NonNullable<Json>
          id: string
          included_emails_per_month: number
          included_whatsapp_per_month: number
          max_connections: number
          max_customers: number
          max_invoices_per_month: number
          max_users: number
          name_ar: string
          name_en: string
          price_annual_sar: number
          price_monthly_sar: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          features_json?: NonNullable<Json>
          id: string
          included_emails_per_month: number
          included_whatsapp_per_month: number
          max_connections: number
          max_customers: number
          max_invoices_per_month: number
          max_users: number
          name_ar: string
          name_en: string
          price_annual_sar: number
          price_monthly_sar: number
        }
        Update: {
          created_at?: string
          features_json?: NonNullable<Json>
          id?: string
          included_emails_per_month?: number
          included_whatsapp_per_month?: number
          max_connections?: number
          max_customers?: number
          max_invoices_per_month?: number
          max_users?: number
          name_ar?: string
          name_en?: string
          price_annual_sar?: number
          price_monthly_sar?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_super_admin: boolean
          phone_e164: string | null
          preferred_locale: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id: string
          is_super_admin?: boolean
          phone_e164?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_super_admin?: boolean
          phone_e164?: string | null
          preferred_locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      promise_invoices: {
        Row: {
          invoice_id: string
          org_id: string
          promise_id: string
        }
        ComputedFields: never
        Insert: {
          invoice_id: string
          org_id: string
          promise_id: string
        }
        Update: {
          invoice_id?: string
          org_id?: string
          promise_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promise_invoices_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promise_invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promise_invoices_promise_id_fkey"
            columns: ["promise_id"]
            isOneToOne: false
            referencedRelation: "payment_promises"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_records: {
        Row: {
          connection_id: string
          entity_type: string
          external_id: string
          fetched_at: string
          id: string
          org_id: string
          payload_hash: string
          raw_payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          entity_type: string
          external_id: string
          fetched_at?: string
          id?: string
          org_id: string
          payload_hash: string
          raw_payload: NonNullable<Json>
        }
        Update: {
          connection_id?: string
          entity_type?: string
          external_id?: string
          fetched_at?: string
          id?: string
          org_id?: string
          payload_hash?: string
          raw_payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "raw_records_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raw_records_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_jobs: {
        Row: {
          channel: string
          contact_id: string | null
          created_at: string
          customer_id: string
          delivered_at: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string
          invoice_id: string
          is_dry_run: boolean
          org_id: string
          payload_preview: string | null
          provider_message_id: string | null
          scheduled_for: string
          sent_at: string | null
          skip_reason: string | null
          stage_key: string
          status: string
          template_category: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          contact_id?: string | null
          created_at?: string
          customer_id: string
          delivered_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key: string
          invoice_id: string
          is_dry_run?: boolean
          org_id: string
          payload_preview?: string | null
          provider_message_id?: string | null
          scheduled_for: string
          sent_at?: string | null
          skip_reason?: string | null
          stage_key: string
          status?: string
          template_category?: string
        }
        Update: {
          channel?: string
          contact_id?: string | null
          created_at?: string
          customer_id?: string
          delivered_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string
          invoice_id?: string
          is_dry_run?: boolean
          org_id?: string
          payload_preview?: string | null
          provider_message_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          skip_reason?: string | null
          stage_key?: string
          status?: string
          template_category?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_jobs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "customer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_jobs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_jobs_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_rules: {
        Row: {
          cooldown_hours: number
          created_at: string
          id: string
          is_active: boolean
          is_default: boolean
          min_balance_sar: number
          name: string
          org_id: string
          steps_json: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooldown_hours?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          min_balance_sar?: number
          name: string
          org_id: string
          steps_json: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          cooldown_hours?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          min_balance_sar?: number
          name?: string
          org_id?: string
          steps_json?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_rules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_cycle: string
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string
          current_period_start: string
          gateway: string | null
          gateway_customer_ref: string | null
          grace_until: string | null
          id: string
          org_id: string
          payment_token_ref: string | null
          plan_id: string
          status: string
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          gateway?: string | null
          gateway_customer_ref?: string | null
          grace_until?: string | null
          id?: string
          org_id: string
          payment_token_ref?: string | null
          plan_id: string
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_cycle?: string
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          gateway?: string | null
          gateway_customer_ref?: string | null
          grace_until?: string | null
          id?: string
          org_id?: string
          payment_token_ref?: string | null
          plan_id?: string
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      support_sessions: {
        Row: {
          admin_user_id: string
          approved_by_user_id: string | null
          created_at: string
          expires_at: string
          id: string
          org_id: string
          reason: string
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          approved_by_user_id?: string | null
          created_at?: string
          expires_at: string
          id?: string
          org_id: string
          reason: string
          status?: string
        }
        Update: {
          admin_user_id?: string
          approved_by_user_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          org_id?: string
          reason?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_sessions_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_sessions_approved_by_user_id_fkey"
            columns: ["approved_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_runs: {
        Row: {
          connection_id: string
          error_summary: string | null
          finished_at: string | null
          id: string
          mode: string
          org_id: string
          records_created: number
          records_failed: number
          records_processed: number
          records_updated: number
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          mode: string
          org_id: string
          records_created?: number
          records_failed?: number
          records_processed?: number
          records_updated?: number
          started_at?: string
          status: string
        }
        Update: {
          connection_id?: string
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          mode?: string
          org_id?: string
          records_created?: number
          records_failed?: number
          records_processed?: number
          records_updated?: number
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_runs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sync_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_counters: {
        Row: {
          emails_sent: number
          id: string
          invoices_synced: number
          org_id: string
          period_ym: string
          updated_at: string
          whatsapp_addon_balance: number
          whatsapp_sent: number
        }
        ComputedFields: never
        Insert: {
          emails_sent?: number
          id?: string
          invoices_synced?: number
          org_id: string
          period_ym: string
          updated_at?: string
          whatsapp_addon_balance?: number
          whatsapp_sent?: number
        }
        Update: {
          emails_sent?: number
          id?: string
          invoices_synced?: number
          org_id?: string
          period_ym?: string
          updated_at?: string
          whatsapp_addon_balance?: number
          whatsapp_sent?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_counters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_organization_workspace: {
        Args: {
          p_city?: string
          p_cr_number?: string
          p_name_ar: string
          p_name_en?: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
