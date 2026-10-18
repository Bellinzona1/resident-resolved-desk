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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      billing_settings: {
        Row: {
          amount_ars: number
          enabled: boolean
          id: boolean
          reason: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount_ars?: number
          enabled?: boolean
          id?: boolean
          reason?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_ars?: number
          enabled?: boolean
          id?: boolean
          reason?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      buildings: {
        Row: {
          address: string
          created_at: string
          id: string
          name: string
          units_count: number
        }
        Insert: {
          address?: string
          created_at?: string
          id?: string
          name: string
          units_count?: number
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          name?: string
          units_count?: number
        }
        Relationships: []
      }
      claim_events: {
        Row: {
          actor_id: string | null
          actor_label: string | null
          attachment_url: string | null
          claim_id: string
          comment: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["claim_status"] | null
          id: string
          to_status: Database["public"]["Enums"]["claim_status"] | null
        }
        Insert: {
          actor_id?: string | null
          actor_label?: string | null
          attachment_url?: string | null
          claim_id: string
          comment?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["claim_status"] | null
          id?: string
          to_status?: Database["public"]["Enums"]["claim_status"] | null
        }
        Update: {
          actor_id?: string | null
          actor_label?: string | null
          attachment_url?: string | null
          claim_id?: string
          comment?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["claim_status"] | null
          id?: string
          to_status?: Database["public"]["Enums"]["claim_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "claim_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_photos: {
        Row: {
          claim_id: string
          created_at: string
          id: string
          uploaded_by: string | null
          url: string
        }
        Insert: {
          claim_id: string
          created_at?: string
          id?: string
          uploaded_by?: string | null
          url: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          id?: string
          uploaded_by?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_photos_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          budget_amount: number | null
          budget_notes: string | null
          building_id: string
          category: Database["public"]["Enums"]["claim_category"]
          contractor_id: string | null
          created_at: string
          created_by: string
          description: string
          id: string
          location: string | null
          number: number
          occurred_on: string
          priority: Database["public"]["Enums"]["claim_priority"]
          resolved_at: string | null
          scheduled_date: string | null
          status: Database["public"]["Enums"]["claim_status"]
          title: string
          unit_id: string | null
          updated_at: string
          work_done: string | null
        }
        Insert: {
          budget_amount?: number | null
          budget_notes?: string | null
          building_id: string
          category?: Database["public"]["Enums"]["claim_category"]
          contractor_id?: string | null
          created_at?: string
          created_by: string
          description?: string
          id?: string
          location?: string | null
          number?: number
          occurred_on?: string
          priority?: Database["public"]["Enums"]["claim_priority"]
          resolved_at?: string | null
          scheduled_date?: string | null
          status?: Database["public"]["Enums"]["claim_status"]
          title: string
          unit_id?: string | null
          updated_at?: string
          work_done?: string | null
        }
        Update: {
          budget_amount?: number | null
          budget_notes?: string | null
          building_id?: string
          category?: Database["public"]["Enums"]["claim_category"]
          contractor_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          location?: string | null
          number?: number
          occurred_on?: string
          priority?: Database["public"]["Enums"]["claim_priority"]
          resolved_at?: string | null
          scheduled_date?: string | null
          status?: Database["public"]["Enums"]["claim_status"]
          title?: string
          unit_id?: string | null
          updated_at?: string
          work_done?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "claims_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_buildings: {
        Row: {
          building_id: string
          contractor_id: string
        }
        Insert: {
          building_id: string
          contractor_id: string
        }
        Update: {
          building_id?: string
          contractor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_buildings_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_buildings_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
        ]
      }
      contractors: {
        Row: {
          created_at: string
          cuit: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          trade: Database["public"]["Enums"]["claim_category"]
        }
        Insert: {
          created_at?: string
          cuit?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          trade?: Database["public"]["Enums"]["claim_category"]
        }
        Update: {
          created_at?: string
          cuit?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          trade?: Database["public"]["Enums"]["claim_category"]
        }
        Relationships: []
      }
      mercadopago_connection: {
        Row: {
          access_token: string
          connected_at: string
          connected_by: string
          email: string | null
          expires_at: string
          id: boolean
          live_mode: boolean
          mp_user_id: string
          nickname: string | null
          refresh_token: string | null
          updated_at: string
        }
        Insert: {
          access_token: string
          connected_at?: string
          connected_by: string
          email?: string | null
          expires_at: string
          id?: boolean
          live_mode?: boolean
          mp_user_id: string
          nickname?: string | null
          refresh_token?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string
          connected_at?: string
          connected_by?: string
          email?: string | null
          expires_at?: string
          id?: boolean
          live_mode?: boolean
          mp_user_id?: string
          nickname?: string | null
          refresh_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      nexa_server_key: {
        Row: {
          id: boolean
          key_hash: string
        }
        Insert: {
          id?: boolean
          key_hash: string
        }
        Update: {
          id?: boolean
          key_hash?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          claim_id: string | null
          created_at: string
          id: string
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          claim_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          claim_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      resident_subscriptions: {
        Row: {
          amount_ars: number
          created_at: string
          id: string
          mp_preapproval_id: string
          next_payment_date: string | null
          payer_email: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_ars: number
          created_at?: string
          id?: string
          mp_preapproval_id: string
          next_payment_date?: string | null
          payer_email: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_ars?: number
          created_at?: string
          id?: string
          mp_preapproval_id?: string
          next_payment_date?: string | null
          payer_email?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      unit_invitations: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          redeemed_at: string | null
          redeemed_by: string | null
          revoked_at: string | null
          tenancy: Database["public"]["Enums"]["tenancy"]
          unit_id: string
        }
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          tenancy: Database["public"]["Enums"]["tenancy"]
          unit_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          revoked_at?: string | null
          tenancy?: Database["public"]["Enums"]["tenancy"]
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_invitations_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_members: {
        Row: {
          created_at: string
          id: string
          tenancy: Database["public"]["Enums"]["tenancy"]
          unit_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          tenancy?: Database["public"]["Enums"]["tenancy"]
          unit_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tenancy?: Database["public"]["Enums"]["tenancy"]
          unit_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_members_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      units: {
        Row: {
          building_id: string
          created_at: string
          id: string
          label: string
        }
        Insert: {
          building_id: string
          created_at?: string
          id?: string
          label: string
        }
        Update: {
          building_id?: string
          created_at?: string
          id?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_unit_invitation: { Args: { _code: string }; Returns: Json }
      admin_mercadopago_status: { Args: never; Returns: Json }
      admin_resident_subscriptions: { Args: never; Returns: Json }
      admin_unit_invitations: { Args: never; Returns: Json }
      can_view_claim: {
        Args: { _claim_id: string; _user_id: string }
        Returns: boolean
      }
      create_building_with_units: {
        Args: { _address: string; _name: string; _units: string[] }
        Returns: Json
      }
      create_unit_invitation: {
        Args: {
          _tenancy: Database["public"]["Enums"]["tenancy"]
          _unit_id: string
        }
        Returns: Json
      }
      has_paid_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      inspect_unit_invitation: { Args: { _code: string }; Returns: Json }
      is_building_member: {
        Args: { _building_id: string; _user_id: string }
        Returns: boolean
      }
      is_unit_member: {
        Args: { _unit_id: string; _user_id: string }
        Returns: boolean
      }
      nexa_server_check: { Args: { _key: string }; Returns: undefined }
      revoke_unit_invitation: {
        Args: { _invitation_id: string }
        Returns: undefined
      }
      server_disable_billing: {
        Args: { _key: string; _user_id: string }
        Returns: undefined
      }
      server_link_mp: {
        Args: {
          _access_token: string
          _connected_by: string
          _email: string
          _expires_at: string
          _key: string
          _live_mode: boolean
          _mp_user_id: string
          _nickname: string
          _refresh_token: string
        }
        Returns: undefined
      }
      server_mp_connection: { Args: { _key: string }; Returns: Json }
      server_open_subscriptions: {
        Args: { _key: string; _user_id: string }
        Returns: Json
      }
      server_save_mp_tokens: {
        Args: {
          _access_token: string
          _expires_at: string
          _key: string
          _live_mode: boolean
          _refresh_token: string
        }
        Returns: undefined
      }
      server_save_subscription: {
        Args: {
          _amount_ars: number
          _key: string
          _next_payment_date: string
          _payer_email: string
          _preapproval_id: string
          _status: Database["public"]["Enums"]["subscription_status"]
          _user_id: string
        }
        Returns: boolean
      }
      server_unlink_mp: {
        Args: { _key: string; _user_id: string }
        Returns: undefined
      }
      set_billing_settings: {
        Args: { _amount_ars: number; _enabled: boolean; _reason: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "residente"
      claim_category:
        | "plomeria"
        | "electricidad"
        | "ascensor"
        | "espacios_comunes"
        | "seguridad"
        | "limpieza"
        | "gas"
        | "humedad"
        | "otros"
      claim_priority: "baja" | "media" | "alta" | "urgente"
      claim_status:
        | "recibido"
        | "en_revision"
        | "presupuestando"
        | "pendiente_aprobacion"
        | "contratista_asignado"
        | "trabajo_programado"
        | "en_proceso"
        | "demorado"
        | "resuelto"
        | "cancelado"
      subscription_status: "pending" | "authorized" | "paused" | "cancelled"
      tenancy: "propietario" | "inquilino"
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
    Enums: {
      app_role: ["admin", "residente"],
      claim_category: [
        "plomeria",
        "electricidad",
        "ascensor",
        "espacios_comunes",
        "seguridad",
        "limpieza",
        "gas",
        "humedad",
        "otros",
      ],
      claim_priority: ["baja", "media", "alta", "urgente"],
      claim_status: [
        "recibido",
        "en_revision",
        "presupuestando",
        "pendiente_aprobacion",
        "contratista_asignado",
        "trabajo_programado",
        "en_proceso",
        "demorado",
        "resuelto",
        "cancelado",
      ],
      subscription_status: ["pending", "authorized", "paused", "cancelled"],
      tenancy: ["propietario", "inquilino"],
    },
  },
} as const
