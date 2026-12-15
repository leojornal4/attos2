export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type OrganizationType =
  | "prefeitura"
  | "camara"
  | "autarquia"
  | "conselho"
  | "outro";

export type MemberRole = "owner" | "admin" | "editor" | "viewer";

export type EditionStatus = "draft" | "scheduled" | "published" | "archived";

export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          cnpj: string | null;
          type: OrganizationType;
          city: string | null;
          state: string | null;
          logo_url: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          cnpj?: string | null;
          type?: OrganizationType;
          city?: string | null;
          state?: string | null;
          logo_url?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["organizations"]["Insert"]>;
      };
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          email: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
      };
      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: MemberRole;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: MemberRole;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["organization_members"]["Insert"]
        >;
      };
      editions: {
        Row: {
          id: string;
          organization_id: string;
          edition_number: string;
          year: number;
          title: string;
          summary: string | null;
          status: EditionStatus;
          published_at: string | null;
          page_count: number | null;
          storage_path: string | null;
          file_hash: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          edition_number: string;
          year: number;
          title: string;
          summary?: string | null;
          status?: EditionStatus;
          published_at?: string | null;
          page_count?: number | null;
          storage_path?: string | null;
          file_hash?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["editions"]["Insert"]>;
      };
      documents: {
        Row: {
          id: string;
          organization_id: string;
          edition_id: string | null;
          title: string;
          category: string;
          act_number: string | null;
          storage_path: string | null;
          file_size_bytes: number | null;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          edition_id?: string | null;
          title: string;
          category: string;
          act_number?: string | null;
          storage_path?: string | null;
          file_size_bytes?: number | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["documents"]["Insert"]>;
      };
      access_logs: {
        Row: {
          id: string;
          organization_id: string;
          edition_id: string | null;
          path: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          edition_id?: string | null;
          path: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["access_logs"]["Insert"]>;
      };
      search_logs: {
        Row: {
          id: string;
          organization_id: string;
          query: string;
          results_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          query: string;
          results_count?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["search_logs"]["Insert"]>;
      };
    };
  };
}
