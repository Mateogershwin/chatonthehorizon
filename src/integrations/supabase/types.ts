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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      badge_submissions: {
        Row: {
          badge: string
          created_at: string
          details: string
          id: string
          image_url: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          created_at?: string
          details?: string
          id?: string
          image_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          badge?: string
          created_at?: string
          details?: string
          id?: string
          image_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "badge_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "badge_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          conversation_id: string
          created_at: string
          ended_at: string | null
          id: string
          kind: string
          started_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          ended_at?: string | null
          id?: string
          kind?: string
          started_by: string
          status?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          kind?: string
          started_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      changelogs: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          highlights: string[]
          id: string
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string
          created_at?: string
          highlights?: string[]
          id?: string
          title: string
          version: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          highlights?: string[]
          id?: string
          title?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "changelogs_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          position: number
          server_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          name: string
          position?: number
          server_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          position?: number
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "channels_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          is_group: boolean
          last_message_at: string
          name: string | null
          owner_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_group?: boolean
          last_message_at?: string
          name?: string | null
          owner_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_group?: boolean
          last_message_at?: string
          name?: string | null
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_requests: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friend_requests_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gifts: {
        Row: {
          created_at: string
          from_user: string
          id: string
          item_id: string
          to_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_user: string
          id?: string
          item_id: string
          to_user: string
        }
        Update: {
          created_at?: string
          from_user?: string
          id?: string
          item_id?: string
          to_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "gifts_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gifts_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_name: string | null
          attachment_size: number | null
          attachment_type: string | null
          attachment_url: string | null
          author_id: string
          bot_id: string | null
          channel_id: string | null
          content: string
          conversation_id: string | null
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_id: string
          bot_id?: string | null
          channel_id?: string | null
          content: string
          conversation_id?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_id?: string
          bot_id?: string | null
          channel_id?: string | null
          content?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          banner_url: string | null
          bio: string
          card_material: string | null
          connections: NonNullable<Json>
          created_at: string
          decoration: string | null
          decoration_scale: number
          decoration_x: number
          display_name: string
          effect: string | null
          frame: string | null
          hidden_badges: string[]
          id: string
          name_style: string | null
          nameplate: string | null
          presence: string
          server_tag_id: string | null
          status: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string
          card_material?: string | null
          connections?: NonNullable<Json>
          created_at?: string
          decoration?: string | null
          decoration_scale?: number
          decoration_x?: number
          display_name: string
          effect?: string | null
          frame?: string | null
          hidden_badges?: string[]
          id: string
          name_style?: string | null
          nameplate?: string | null
          presence?: string
          server_tag_id?: string | null
          status?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string
          card_material?: string | null
          connections?: NonNullable<Json>
          created_at?: string
          decoration?: string | null
          decoration_scale?: number
          decoration_x?: number
          display_name?: string
          effect?: string | null
          frame?: string | null
          hidden_badges?: string[]
          id?: string
          name_style?: string | null
          nameplate?: string | null
          presence?: string
          server_tag_id?: string | null
          status?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_server_tag_fk"
            columns: ["server_tag_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_claims: {
        Row: {
          claimed_at: string
          reward_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          reward_id: string
          user_id: string
        }
        Update: {
          claimed_at?: string
          reward_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_claims_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          amount: number
          id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id: string
        }
        Update: {
          amount?: number
          id?: string
        }
        Relationships: []
      }
      server_boosts: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          server_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          server_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          server_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_boosts_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "server_boosts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      server_bots: {
        Row: {
          added_at: string
          added_by: string | null
          bot_id: string
          server_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          bot_id: string
          server_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          bot_id?: string
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_bots_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "server_bots_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      server_invites: {
        Row: {
          code: string
          server_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          server_id: string
        }
        Update: {
          code?: string
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_invites_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      server_member_roles: {
        Row: {
          assigned_at: string
          role_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          role_id: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_member_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "server_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "server_member_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      server_members: {
        Row: {
          joined_at: string
          server_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          server_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          server_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_members_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "server_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      server_roles: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          permissions: string[]
          position: number
          server_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          permissions?: string[]
          position?: number
          server_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          permissions?: string[]
          position?: number
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "server_roles_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      servers: {
        Row: {
          banner_url: string | null
          created_at: string
          description: string
          discoverable: boolean
          icon_emoji: string | null
          icon_url: string | null
          id: string
          is_official: boolean
          name: string
          owner_id: string | null
          tag: string | null
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          created_at?: string
          description?: string
          discoverable?: boolean
          icon_emoji?: string | null
          icon_url?: string | null
          id?: string
          is_official?: boolean
          name: string
          owner_id?: string | null
          tag?: string | null
        }
        Update: {
          banner_url?: string | null
          created_at?: string
          description?: string
          discoverable?: boolean
          icon_emoji?: string | null
          icon_url?: string | null
          id?: string
          is_official?: boolean
          name?: string
          owner_id?: string | null
          tag?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "servers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_items: {
        Row: {
          exclusive: boolean
          id: string
          kind: string
          price: number
          rarity: string
        }
        ComputedFields: never
        Insert: {
          exclusive?: boolean
          id: string
          kind: string
          price: number
          rarity: string
        }
        Update: {
          exclusive?: boolean
          id?: string
          kind?: string
          price?: number
          rarity?: string
        }
        Relationships: []
      }
      user_badges: {
        Row: {
          badge: string
          expires_at: string | null
          granted_at: string
          plus_tier: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          expires_at?: string | null
          granted_at?: string
          plus_tier?: string | null
          user_id: string
        }
        Update: {
          badge?: string
          expires_at?: string | null
          granted_at?: string
          plus_tier?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_items: {
        Row: {
          acquired_at: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          item_id: string
          user_id: string
        }
        Update: {
          acquired_at?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
        ComputedFields: never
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
      wallets: {
        Row: {
          daily_claimed_on: string | null
          glomes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_claimed_on?: string | null
          glomes?: number
          user_id: string
        }
        Update: {
          daily_claimed_on?: string | null
          glomes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_group_members: {
        Args: { _conv: string; _members: string[] }
        Returns: undefined
      }
      admin_give_glomes: {
        Args: { _amount: number; _username: string }
        Returns: undefined
      }
      admin_give_item: {
        Args: { _item: string; _username: string }
        Returns: undefined
      }
      admin_set_badge: {
        Args: { _badge: string; _grant: boolean; _username: string }
        Returns: undefined
      }
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      assign_server_role: {
        Args: {
          _assign: boolean
          _role: string
          _server: string
          _user: string
        }
        Returns: undefined
      }
      boost_server: { Args: { _server: string }; Returns: number }
      buy_item: { Args: { _item: string }; Returns: undefined }
      buy_plus: { Args: Record<PropertyKey, never>; Returns: undefined }
      can_access_channel: {
        Args: { _channel: string; _user: string }
        Returns: boolean
      }
      can_use_item: { Args: { _item: string; _user: string }; Returns: boolean }
      claim_daily: { Args: Record<PropertyKey, never>; Returns: number }
      claim_reward: { Args: { _reward: string }; Returns: number }
      create_group: {
        Args: { _members: string[]; _name: string }
        Returns: string
      }
      create_server: {
        Args: { _emoji: string; _name: string }
        Returns: string
      }
      delete_server_role: {
        Args: { _role: string; _server: string }
        Returns: undefined
      }
      discover_servers: {
        Args: { _q?: string }
        Returns: {
          banner_url: string
          boost_count: number
          description: string
          icon_emoji: string
          icon_url: string
          id: string
          is_member: boolean
          is_official: boolean
          member_count: number
          name: string
          tag: string
        }[]
      }
      end_call: { Args: { _call: string }; Returns: undefined }
      extend_plus: { Args: { _user: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_server_permission: {
        Args: { _permission: string; _server: string; _user: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { _conv: string; _user: string }
        Returns: boolean
      }
      is_moderator: { Args: { _user: string }; Returns: boolean }
      is_server_member: {
        Args: { _server: string; _user: string }
        Returns: boolean
      }
      is_server_owner: {
        Args: { _server: string; _user: string }
        Returns: boolean
      }
      is_supreme: { Args: { _user: string }; Returns: boolean }
      is_true_owner: { Args: { _user: string }; Returns: boolean }
      join_public_server: { Args: { _server: string }; Returns: string }
      join_server: { Args: { _code: string }; Returns: string }
      kick_server_member: {
        Args: { _server: string; _user: string }
        Returns: undefined
      }
      mark_call_active: { Args: { _call: string }; Returns: undefined }
      mod_servers: {
        Args: Record<PropertyKey, never>
        Returns: {
          boost_count: number
          created_at: string
          icon_emoji: string
          icon_url: string
          id: string
          is_official: boolean
          member_count: number
          message_count: number
          name: string
          owner_username: string
          tag: string
        }[]
      }
      my_access: { Args: Record<PropertyKey, never>; Returns: Json }
      open_dm: { Args: { _other: string }; Returns: string }
      post_bot_message: {
        Args: {
          _author: string
          _bot: string
          _channel: string
          _content: string
        }
        Returns: undefined
      }
      respond_friend_request: {
        Args: { _accept: boolean; _id: string }
        Returns: undefined
      }
      review_badge_submission: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      save_server_role: {
        Args: {
          _color: string
          _name: string
          _permissions: string[]
          _position?: number
          _role: string
          _server: string
        }
        Returns: string
      }
      send_friend_request: { Args: { _username: string }; Returns: string }
      send_gift: {
        Args: { _item: string; _username: string }
        Returns: undefined
      }
      server_boost_count: { Args: { _server: string }; Returns: number }
      server_boost_level: { Args: { _server: string }; Returns: number }
      set_admin_plus_badge: { Args: { _on: boolean }; Returns: undefined }
      set_owner_plus_tier: { Args: { _tier: string }; Returns: undefined }
      set_server_bot: {
        Args: { _bot: string; _on: boolean; _server: string }
        Returns: undefined
      }
      set_vanity_invite: {
        Args: { _code: string; _server: string }
        Returns: string
      }
      start_call: { Args: { _conv: string; _kind: string }; Returns: string }
      submit_badge_request: {
        Args: {
          _badge: string
          _details: string
          _image_url: string
          _title: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "owner" | "admin" | "user"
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
      app_role: ["owner", "admin", "user"],
    },
  },
} as const
