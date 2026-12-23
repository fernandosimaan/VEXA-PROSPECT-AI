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
      activity_log: {
        Row: {
          action: string
          actor_id: string | null
          changes: NonNullable<Json>
          company_id: string | null
          created_at: string
          deal_id: string | null
          entity_id: string
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          deal_id?: string | null
          entity_id: string
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          company_id?: string | null
          created_at?: string
          deal_id?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      agenda_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          start_time: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          start_time: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: []
      }
      agenda_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          reason: string | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_date_hours: {
        Row: {
          created_at: string
          created_by: string | null
          day: string
          end_time: string
          id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          day: string
          end_time: string
          id?: string
          start_time: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          day?: string
          end_time?: string
          id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_date_hours_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_settings: {
        Row: {
          buffer_minutes: number
          horizon_days: number
          id: boolean
          meeting_minutes: number
          min_notice_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buffer_minutes?: number
          horizon_days?: number
          id?: boolean
          meeting_minutes?: number
          min_notice_hours?: number
          updated_at?: string
        }
        Update: {
          buffer_minutes?: number
          horizon_days?: number
          id?: boolean
          meeting_minutes?: number
          min_notice_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_budgets: {
        Row: {
          active: boolean
          campaign_id: string | null
          created_at: string
          id: string
          limit_usd: number
          period: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          campaign_id?: string | null
          created_at?: string
          id?: string
          limit_usd: number
          period: string
          scope: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          campaign_id?: string | null
          created_at?: string
          id?: string
          limit_usd?: number
          period?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_budgets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_logs: {
        Row: {
          campaign_id: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          estimated_cost: number
          execution_time_ms: number | null
          id: string
          model: string
          provider: string
          request_id: string | null
          status: string
          task_type: string
          tokens_input: number
          tokens_output: number
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          estimated_cost?: number
          execution_time_ms?: number | null
          id?: string
          model: string
          provider: string
          request_id?: string | null
          status: string
          task_type: string
          tokens_input?: number
          tokens_output?: number
        }
        Update: {
          campaign_id?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          estimated_cost?: number
          execution_time_ms?: number | null
          id?: string
          model?: string
          provider?: string
          request_id?: string | null
          status?: string
          task_type?: string
          tokens_input?: number
          tokens_output?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audits: {
        Row: {
          ai_log_id: string | null
          company_id: string
          confidence: number | null
          created_at: string
          created_by: string | null
          hypotheses: NonNullable<Json>
          id: string
          input_hash: string | null
          observed_facts: NonNullable<Json>
          opportunities: NonNullable<Json>
          recommended_service_id: string | null
          site_issues: string[]
          site_score: number | null
          sources: NonNullable<Json>
          summary: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          ai_log_id?: string | null
          company_id: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          hypotheses?: NonNullable<Json>
          id?: string
          input_hash?: string | null
          observed_facts?: NonNullable<Json>
          opportunities?: NonNullable<Json>
          recommended_service_id?: string | null
          site_issues?: string[]
          site_score?: number | null
          sources?: NonNullable<Json>
          summary?: string | null
          version: number
        }
        Update: {
          ai_log_id?: string | null
          company_id?: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          hypotheses?: NonNullable<Json>
          id?: string
          input_hash?: string | null
          observed_facts?: NonNullable<Json>
          opportunities?: NonNullable<Json>
          recommended_service_id?: string | null
          site_issues?: string[]
          site_score?: number | null
          sources?: NonNullable<Json>
          summary?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "audits_ai_log_id_fkey"
            columns: ["ai_log_id"]
            isOneToOne: false
            referencedRelation: "ai_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_recommended_service_id_fkey"
            columns: ["recommended_service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_logs: {
        Row: {
          created_at: string
          error_message: string | null
          execution_id: string | null
          finished_at: string | null
          id: string
          payload: Json | null
          request_id: string | null
          started_at: string | null
          status: string
          workflow_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          execution_id?: string | null
          finished_at?: string | null
          id?: string
          payload?: Json | null
          request_id?: string | null
          started_at?: string | null
          status: string
          workflow_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          execution_id?: string | null
          finished_at?: string | null
          id?: string
          payload?: Json | null
          request_id?: string | null
          started_at?: string | null
          status?: string
          workflow_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_logs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "automation_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_requests: {
        Row: {
          error_message: string | null
          finished_at: string | null
          id: string
          idempotency_key: string
          operation: string
          payload: NonNullable<Json>
          requested_at: string
          requested_by: string | null
          result: Json | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key: string
          operation: string
          payload?: NonNullable<Json>
          requested_at?: string
          requested_by?: string | null
          result?: Json | null
          started_at?: string | null
          status?: string
        }
        Update: {
          error_message?: string | null
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          operation?: string
          payload?: NonNullable<Json>
          requested_at?: string
          requested_by?: string | null
          result?: Json | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_settings: {
        Row: {
          daily_limit: number
          differentials: string
          enabled_by: string | null
          extra_quota: number
          extra_quota_on: string | null
          human_pause_hours: number
          id: boolean
          ignore_phones: string[]
          min_score: number
          next_outbound_at: string | null
          notify_phones: string[]
          outreach_enabled: boolean
          owner_phone: string | null
          paused_at: string | null
          paused_reason: string | null
          price_reveal_after: number
          replies_enabled: boolean
          updated_at: string
          warmup_started_on: string | null
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          differentials?: string
          enabled_by?: string | null
          extra_quota?: number
          extra_quota_on?: string | null
          human_pause_hours?: number
          id?: boolean
          ignore_phones?: string[]
          min_score?: number
          next_outbound_at?: string | null
          notify_phones?: string[]
          outreach_enabled?: boolean
          owner_phone?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          price_reveal_after?: number
          replies_enabled?: boolean
          updated_at?: string
          warmup_started_on?: string | null
        }
        Update: {
          daily_limit?: number
          differentials?: string
          enabled_by?: string | null
          extra_quota?: number
          extra_quota_on?: string | null
          human_pause_hours?: number
          id?: boolean
          ignore_phones?: string[]
          min_score?: number
          next_outbound_at?: string | null
          notify_phones?: string[]
          outreach_enabled?: boolean
          owner_phone?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          price_reveal_after?: number
          replies_enabled?: boolean
          updated_at?: string
          warmup_started_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bot_settings_enabled_by_fkey"
            columns: ["enabled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_leads: {
        Row: {
          campaign_id: string
          company_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          company_id: string
          created_at?: string
          id?: string
        }
        Update: {
          campaign_id?: string
          company_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_services: {
        Row: {
          campaign_id: string
          service_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          service_id: string
        }
        Update: {
          campaign_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_services_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          daily_limit: number | null
          id: string
          last_run_at: string | null
          last_run_summary: Json | null
          location: string | null
          name: string
          search_parameters: NonNullable<Json>
          segment: string | null
          status: string
          target_quantity: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          daily_limit?: number | null
          id?: string
          last_run_at?: string | null
          last_run_summary?: Json | null
          location?: string | null
          name: string
          search_parameters?: NonNullable<Json>
          segment?: string | null
          status?: string
          target_quantity?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          daily_limit?: number | null
          id?: string
          last_run_at?: string | null
          last_run_summary?: Json | null
          location?: string | null
          name?: string
          search_parameters?: NonNullable<Json>
          segment?: string | null
          status?: string
          target_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          archived_at: string | null
          city: string | null
          created_at: string
          created_by: string | null
          do_not_contact: boolean
          email: string | null
          google_maps_url: string | null
          id: string
          instagram_url: string | null
          lead_score: number | null
          name: string
          notes: string | null
          phone: string | null
          phone_normalized: string | null
          scored_at: string | null
          segment: string | null
          source: string
          source_id: string | null
          state: string | null
          status: string
          updated_at: string
          website: string | null
          website_domain: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          archived_at?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          do_not_contact?: boolean
          email?: string | null
          google_maps_url?: string | null
          id?: string
          instagram_url?: string | null
          lead_score?: number | null
          name: string
          notes?: string | null
          phone?: string | null
          phone_normalized?: string | null
          scored_at?: string | null
          segment?: string | null
          source?: string
          source_id?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          website_domain?: string | null
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          do_not_contact?: boolean
          email?: string | null
          google_maps_url?: string | null
          id?: string
          instagram_url?: string | null
          lead_score?: number | null
          name?: string
          notes?: string | null
          phone?: string | null
          phone_normalized?: string | null
          scored_at?: string | null
          segment?: string | null
          source?: string
          source_id?: string | null
          state?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          website_domain?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          archived_at: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          position: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          position?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          position?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          ai_log_id: string | null
          content: string | null
          conversation_id: string
          created_at: string
          direction: string
          external_id: string | null
          id: string
          kind: string
          processed: boolean
          sent_by: string
        }
        ComputedFields: never
        Insert: {
          ai_log_id?: string | null
          content?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          external_id?: string | null
          id?: string
          kind?: string
          processed?: boolean
          sent_by?: string
        }
        Update: {
          ai_log_id?: string | null
          content?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          external_id?: string | null
          id?: string
          kind?: string
          processed?: boolean
          sent_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_ai_log_id_fkey"
            columns: ["ai_log_id"]
            isOneToOne: false
            referencedRelation: "ai_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          bot_paused_until: string | null
          company_id: string | null
          created_at: string
          discovery: NonNullable<Json>
          followup_count: number
          handoff_reason: string | null
          id: string
          interest: string | null
          last_followup_at: string | null
          last_human_alert_at: string | null
          last_inbound_at: string | null
          last_outbound_at: string | null
          meeting_id: string | null
          objection_count: number
          offered_at: string | null
          offered_slots: Json | null
          phone: string
          price_asks: number
          resume_at: string | null
          resume_note: string | null
          reviewed_at: string | null
          reviewed_url: string | null
          site_review: string | null
          status: string
          summary: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bot_paused_until?: string | null
          company_id?: string | null
          created_at?: string
          discovery?: NonNullable<Json>
          followup_count?: number
          handoff_reason?: string | null
          id?: string
          interest?: string | null
          last_followup_at?: string | null
          last_human_alert_at?: string | null
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          meeting_id?: string | null
          objection_count?: number
          offered_at?: string | null
          offered_slots?: Json | null
          phone: string
          price_asks?: number
          resume_at?: string | null
          resume_note?: string | null
          reviewed_at?: string | null
          reviewed_url?: string | null
          site_review?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Update: {
          bot_paused_until?: string | null
          company_id?: string | null
          created_at?: string
          discovery?: NonNullable<Json>
          followup_count?: number
          handoff_reason?: string | null
          id?: string
          interest?: string | null
          last_followup_at?: string | null
          last_human_alert_at?: string | null
          last_inbound_at?: string | null
          last_outbound_at?: string | null
          meeting_id?: string | null
          objection_count?: number
          offered_at?: string | null
          offered_slots?: Json | null
          phone?: string
          price_asks?: number
          resume_at?: string | null
          resume_note?: string | null
          reviewed_at?: string | null
          reviewed_url?: string | null
          site_review?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          archived_at: string | null
          closed_at: string | null
          company_id: string
          contact_id: string | null
          created_at: string
          estimated_value: number | null
          expected_close_date: string | null
          id: string
          lost_reason: string | null
          probability: number | null
          proposal_value: number | null
          responsible_user: string | null
          service_id: string | null
          stage: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          closed_at?: string | null
          company_id: string
          contact_id?: string | null
          created_at?: string
          estimated_value?: number | null
          expected_close_date?: string | null
          id?: string
          lost_reason?: string | null
          probability?: number | null
          proposal_value?: number | null
          responsible_user?: string | null
          service_id?: string | null
          stage?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          closed_at?: string | null
          company_id?: string
          contact_id?: string | null
          created_at?: string
          estimated_value?: number | null
          expected_close_date?: string | null
          id?: string
          lost_reason?: string | null
          probability?: number | null
          proposal_value?: number | null
          responsible_user?: string | null
          service_id?: string | null
          stage?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_responsible_user_fkey"
            columns: ["responsible_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          company_id: string | null
          created_at: string
          id: string
          mime_type: string
          name: string
          notes: string | null
          size_bytes: number
          storage_path: string
          uploaded: boolean
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          company_id?: string | null
          created_at?: string
          id?: string
          mime_type: string
          name: string
          notes?: string | null
          size_bytes: number
          storage_path: string
          uploaded?: boolean
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          company_id?: string | null
          created_at?: string
          id?: string
          mime_type?: string
          name?: string
          notes?: string | null
          size_bytes?: number
          storage_path?: string
          uploaded?: boolean
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_credentials: {
        Row: {
          connected_at: string
          connected_by: string | null
          email: string | null
          id: boolean
          refresh_token_enc: string
          scopes: string | null
        }
        ComputedFields: never
        Insert: {
          connected_at?: string
          connected_by?: string | null
          email?: string | null
          id?: boolean
          refresh_token_enc: string
          scopes?: string | null
        }
        Update: {
          connected_at?: string
          connected_by?: string | null
          email?: string | null
          id?: boolean
          refresh_token_enc?: string
          scopes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "google_credentials_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_settings: {
        Row: {
          configuration: NonNullable<Json>
          enabled: boolean
          id: string
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          configuration?: NonNullable<Json>
          enabled?: boolean
          id?: string
          provider: string
          updated_at?: string
        }
        Update: {
          configuration?: NonNullable<Json>
          enabled?: boolean
          id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      interactions: {
        Row: {
          channel: string
          company_id: string
          contact_id: string | null
          content: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          direction: string
          id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          company_id: string
          contact_id?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          direction: string
          id?: string
          type?: string
        }
        Update: {
          channel?: string
          company_id?: string
          contact_id?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          direction?: string
          id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "interactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interactions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interactions_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_scores: {
        Row: {
          ai_score: number | null
          audit_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          criteria: NonNullable<Json>
          deterministic_score: number | null
          id: string
          justification: string
          score: number
        }
        ComputedFields: never
        Insert: {
          ai_score?: number | null
          audit_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          criteria?: NonNullable<Json>
          deterministic_score?: number | null
          id?: string
          justification: string
          score: number
        }
        Update: {
          ai_score?: number | null
          audit_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          criteria?: NonNullable<Json>
          deterministic_score?: number | null
          id?: string
          justification?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "lead_scores_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "audits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_scores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_scores_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          cancelled_at: string | null
          company_id: string | null
          contact_name: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          google_event_id: string | null
          id: string
          meet_link: string | null
          notes: string | null
          phone: string | null
          reminder_sent_at: string | null
          source: string
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          company_id?: string | null
          contact_name?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          google_event_id?: string | null
          id?: string
          meet_link?: string | null
          notes?: string | null
          phone?: string | null
          reminder_sent_at?: string | null
          source?: string
          starts_at: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          company_id?: string | null
          contact_name?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          google_event_id?: string | null
          id?: string
          meet_link?: string | null
          notes?: string | null
          phone?: string | null
          reminder_sent_at?: string | null
          source?: string
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_messages: {
        Row: {
          ai_log_id: string | null
          approved_at: string | null
          approved_by: string | null
          audit_id: string | null
          auto_approved: boolean
          channel: string
          company_id: string
          contact_id: string | null
          content: string
          created_at: string
          created_by: string | null
          deal_id: string | null
          diagnosis: string | null
          id: string
          next_action: string | null
          qualification_questions: NonNullable<Json>
          rejected_reason: string | null
          sent_at: string | null
          sent_via: string | null
          service_id: string | null
          status: string
          subject: string | null
          updated_at: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          ai_log_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          audit_id?: string | null
          auto_approved?: boolean
          channel: string
          company_id: string
          contact_id?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          diagnosis?: string | null
          id?: string
          next_action?: string | null
          qualification_questions?: NonNullable<Json>
          rejected_reason?: string | null
          sent_at?: string | null
          sent_via?: string | null
          service_id?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Update: {
          ai_log_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          audit_id?: string | null
          auto_approved?: boolean
          channel?: string
          company_id?: string
          contact_id?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          diagnosis?: string | null
          id?: string
          next_action?: string | null
          qualification_questions?: NonNullable<Json>
          rejected_reason?: string | null
          sent_at?: string | null
          sent_via?: string | null
          service_id?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "outreach_messages_ai_log_id_fkey"
            columns: ["ai_log_id"]
            isOneToOne: false
            referencedRelation: "ai_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "audits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outreach_messages_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      places_usage: {
        Row: {
          campaign_id: string | null
          created_at: string
          created_by: string | null
          id: string
          requests: number
          results: number
          sku: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          requests: number
          results?: number
          sku?: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          requests?: number
          results?: number
          sku?: string
        }
        Relationships: [
          {
            foreignKeyName: "places_usage_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_usage_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          deal_id: string | null
          id: string
          notes: string | null
          sent_at: string | null
          service_id: string | null
          status: string
          updated_at: string
          valid_until: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          notes?: string | null
          sent_at?: string | null
          service_id?: string | null
          status?: string
          updated_at?: string
          valid_until?: string | null
          value: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          id?: string
          notes?: string | null
          sent_at?: string | null
          service_id?: string | null
          status?: string
          updated_at?: string
          valid_until?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      service_bundle_items: {
        Row: {
          bundle_id: string
          service_id: string
        }
        ComputedFields: never
        Insert: {
          bundle_id: string
          service_id: string
        }
        Update: {
          bundle_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_bundle_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "service_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_bundle_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      service_bundles: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
          when_to_recommend: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
          when_to_recommend?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
          when_to_recommend?: string | null
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          benefits: string | null
          commercial_model: string | null
          created_at: string
          deliverables: string | null
          description: string | null
          id: string
          monthly_max: number | null
          monthly_min: number | null
          name: string
          price_max: number | null
          price_min: number | null
          problems_solved: string | null
          target_audience: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          benefits?: string | null
          commercial_model?: string | null
          created_at?: string
          deliverables?: string | null
          description?: string | null
          id?: string
          monthly_max?: number | null
          monthly_min?: number | null
          name: string
          price_max?: number | null
          price_min?: number | null
          problems_solved?: string | null
          target_audience?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          benefits?: string | null
          commercial_model?: string | null
          created_at?: string
          deliverables?: string | null
          description?: string | null
          id?: string
          monthly_max?: number | null
          monthly_min?: number | null
          name?: string
          price_max?: number | null
          price_min?: number | null
          problems_solved?: string | null
          target_audience?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          company_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          status: string
          suggestion_key: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          company_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          status?: string
          suggestion_key?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          company_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          status?: string
          suggestion_key?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_spend: { Args: { p_period?: string }; Returns: number }
      dashboard_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      deal_reached_stages: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          deal_id: string
          stage: string
        }[]
      }
      followup_suggestions: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          company_name: string
          days: number
          deal_id: string
          detail: string
          key: string
          kind: string
          priority: string
          title: string
        }[]
      }
      normalize_domain: { Args: { url: string }; Returns: string }
      normalize_phone: { Args: { phone: string }; Returns: string }
      places_usage_month: { Args: { p_sku?: string }; Returns: number }
      report_overview: { Args: { p_from: string }; Returns: Json }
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

