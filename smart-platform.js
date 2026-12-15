
import { createClient } from
  "https://esm.sh/@supabase/supabase-js@2";

const config = window.SMART_PLATFORM_CONFIG;

const supabase = createClient(
  config.supabaseUrl,
  config.supabasePublishableKey
);

function getAppId(appId) {
  const id = appId || window.SMART_PLATFORM_APP_ID;
  if (!id) throw new Error("App-ID saknas.");
  return id;
}

function localKey(appId, key) {
  return `smart-platform:${appId}:${key}`;
}

export const SmartPlatform = {

  supabase,

  // -------------------------
  // AUTHENTICATION
  // -------------------------

  auth: {

    async register(email, password) {
      return supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.href
        }
      });
    },

    async login(email, password) {
      return supabase.auth.signInWithPassword({
        email,
        password
      });
    },

    async logout() {
      return supabase.auth.signOut();
    },

    async getUser() {
      return supabase.auth.getUser();
    },

    async resetPassword(email) {
      return supabase.auth.resetPasswordForEmail(
        email,
        { redirectTo: window.location.href }
      );
    },

    onChange(callback) {
      return supabase.auth.onAuthStateChange(callback);
    }
  },

  // -------------------------
  // LOCAL STORAGE – GUEST
  // -------------------------

  local: {

    get(appId, key) {
      const value = localStorage.getItem(
        localKey(getAppId(appId), key)
      );

      return value === null ? null : JSON.parse(value);
    },

    set(appId, key, value) {
      localStorage.setItem(
        localKey(getAppId(appId), key),
        JSON.stringify(value)
      );

      return value;
    },

    remove(appId, key) {
      localStorage.removeItem(
        localKey(getAppId(appId), key)
      );
    }
  },

  // -------------------------
  // CLOUD STORAGE
  // -------------------------

  data: {

    async get(appId, key) {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;
      if (!userData.user) throw new Error("Du måste logga in.");

      const { data, error } = await supabase
        .from("user_data")
        .select("data")
        .eq("user_id", userData.user.id)
        .eq("app_id", getAppId(appId))
        .eq("data_key", key)
        .maybeSingle();

      if (error) throw error;

      return data ? data.data : null;
    },

    async set(appId, key, value) {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;
      if (!userData.user) throw new Error("Du måste logga in.");

      const { data, error } = await supabase
        .from("user_data")
        .upsert({
          user_id: userData.user.id,
          app_id: getAppId(appId),
          data_key: key,
          data: value,
          updated_at: new Date().toISOString()
        }, {
          onConflict: "user_id,app_id,data_key"
        })
        .select("data")
        .single();

      if (error) throw error;

      return data.data;
    },

    async remove(appId, key) {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;
      if (!userData.user) throw new Error("Du måste logga in.");

      const { error } = await supabase
        .from("user_data")
        .delete()
        .eq("user_id", userData.user.id)
        .eq("app_id", getAppId(appId))
        .eq("data_key", key);

      if (error) throw error;
    },

    // Flytta lokal data utan att skriva över molndata.
    async migrateLocalIfCloudEmpty(appId, key) {
      const localValue = SmartPlatform.local.get(appId, key);

      if (localValue === null) {
        return { status: "no-local-data" };
      }

      const cloudValue = await this.get(appId, key);

      if (cloudValue !== null) {
        return {
          status: "cloud-already-has-data",
          localValue,
          cloudValue
        };
      }

      await this.set(appId, key, localValue);

      return { status: "migrated" };
    }
  }
};

window.SmartPlatform = SmartPlatform;
