
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_insights": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"id": string,"insight_type": string,"model": string | null,"period_end": string | null,"period_start": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"created_at"?: string,"id"?: string,"insight_type": string,"model"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"insight_type"?: string,"model"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"id": string,"model": string | null,"role": string,"structured": Json | null,"tokens_in": number | null,"tokens_out": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"id"?: string,"model"?: string | null,"role": string,"structured"?: Json | null,"tokens_in"?: number | null,"tokens_out"?: number | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"model"?: string | null,"role"?: string,"structured"?: Json | null,"tokens_in"?: number | null,"tokens_out"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_user_id_fkey"
      columns: ["conversation_id","user_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"daily_summaries": {
                  Row: {
                    "created_at": string,"exercise_minutes": number | null,"habit_completion_pct": number | null,"id": string,"mood": number | null,"score": number | null,"score_breakdown": NonNullable<Json>,"sleep_minutes": number | null,"steps": number | null,"summary_date": string,"updated_at": string,"user_id": string,"water_ml": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exercise_minutes"?: number | null,"habit_completion_pct"?: number | null,"id"?: string,"mood"?: number | null,"score"?: number | null,"score_breakdown"?: NonNullable<Json>,"sleep_minutes"?: number | null,"steps"?: number | null,"summary_date": string,"updated_at"?: string,"user_id": string,"water_ml"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"exercise_minutes"?: number | null,"habit_completion_pct"?: number | null,"id"?: string,"mood"?: number | null,"score"?: number | null,"score_breakdown"?: NonNullable<Json>,"sleep_minutes"?: number | null,"steps"?: number | null,"summary_date"?: string,"updated_at"?: string,"user_id"?: string,"water_ml"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"daily_tasks": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"due_date": string | null,"goal_id": string | null,"id": string,"notes": string | null,"priority": string,"status": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"goal_id"?: string | null,"id"?: string,"notes"?: string | null,"priority"?: string,"status"?: string,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"goal_id"?: string | null,"id"?: string,"notes"?: string | null,"priority"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_tasks_goal_id_user_id_fkey"
      columns: ["goal_id","user_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"discipline_logs": {
                  Row: {
                    "context_note": string | null,"created_at": string,"id": string,"is_relapse": boolean,"log_date": string,"logged_at": string,"quantity": number,"tracker_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "context_note"?: string | null,"created_at"?: string,"id"?: string,"is_relapse"?: boolean,"log_date": string,"logged_at"?: string,"quantity"?: number,"tracker_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "context_note"?: string | null,"created_at"?: string,"id"?: string,"is_relapse"?: boolean,"log_date"?: string,"logged_at"?: string,"quantity"?: number,"tracker_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discipline_logs_tracker_id_user_id_fkey"
      columns: ["tracker_id","user_id"]
isOneToOne: false
      referencedRelation: "discipline_trackers"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"discipline_trackers": {
                  Row: {
                    "category": string,"created_at": string,"daily_limit": number | null,"goal_mode": string,"id": string,"is_active": boolean,"name": string,"started_on": string,"unit": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"daily_limit"?: number | null,"goal_mode"?: string,"id"?: string,"is_active"?: boolean,"name": string,"started_on"?: string,"unit"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"daily_limit"?: number | null,"goal_mode"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"started_on"?: string,"unit"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"goals": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"description": string | null,"id": string,"priority": string,"progress_pct": number,"start_date": string,"status": string,"target_date": string | null,"timeframe": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"priority"?: string,"progress_pct"?: number,"start_date"?: string,"status"?: string,"target_date"?: string | null,"timeframe": string,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"priority"?: string,"progress_pct"?: number,"start_date"?: string,"status"?: string,"target_date"?: string | null,"timeframe"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"habit_logs": {
                  Row: {
                    "created_at": string,"habit_id": string,"id": string,"log_date": string,"note": string | null,"status": string,"updated_at": string,"user_id": string,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"habit_id": string,"id"?: string,"log_date": string,"note"?: string | null,"status": string,"updated_at"?: string,"user_id": string,"value"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"habit_id"?: string,"id"?: string,"log_date"?: string,"note"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_logs_habit_id_user_id_fkey"
      columns: ["habit_id","user_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "archived_at": string | null,"category": string,"color": string | null,"created_at": string,"description": string | null,"frequency": string,"goal_id": string | null,"id": string,"interval_days": number | null,"is_archived": boolean,"name": string,"reminder_enabled": boolean,"reminder_time": string | null,"sort_order": number,"start_date": string,"target_unit": string | null,"target_value": number | null,"times_per_week": number | null,"updated_at": string,"user_id": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category": string,"color"?: string | null,"created_at"?: string,"description"?: string | null,"frequency": string,"goal_id"?: string | null,"id"?: string,"interval_days"?: number | null,"is_archived"?: boolean,"name": string,"reminder_enabled"?: boolean,"reminder_time"?: string | null,"sort_order"?: number,"start_date"?: string,"target_unit"?: string | null,"target_value"?: number | null,"times_per_week"?: number | null,"updated_at"?: string,"user_id": string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "archived_at"?: string | null,"category"?: string,"color"?: string | null,"created_at"?: string,"description"?: string | null,"frequency"?: string,"goal_id"?: string | null,"id"?: string,"interval_days"?: number | null,"is_archived"?: boolean,"name"?: string,"reminder_enabled"?: boolean,"reminder_time"?: string | null,"sort_order"?: number,"start_date"?: string,"target_unit"?: string | null,"target_value"?: number | null,"times_per_week"?: number | null,"updated_at"?: string,"user_id"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "habits_goal_id_user_id_fkey"
      columns: ["goal_id","user_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"health_metrics": {
                  Row: {
                    "created_at": string,"custom_label": string | null,"external_id": string | null,"id": string,"is_estimated": boolean,"log_date": string,"measured_at": string,"metric_type": string,"note": string | null,"source": string,"unit": string | null,"updated_at": string,"user_id": string,"value": number,"value_secondary": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"custom_label"?: string | null,"external_id"?: string | null,"id"?: string,"is_estimated"?: boolean,"log_date": string,"measured_at"?: string,"metric_type": string,"note"?: string | null,"source"?: string,"unit"?: string | null,"updated_at"?: string,"user_id": string,"value": number,"value_secondary"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"custom_label"?: string | null,"external_id"?: string | null,"id"?: string,"is_estimated"?: boolean,"log_date"?: string,"measured_at"?: string,"metric_type"?: string,"note"?: string | null,"source"?: string,"unit"?: string | null,"updated_at"?: string,"user_id"?: string,"value"?: number,"value_secondary"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"health_records": {
                  Row: {
                    "category": string,"created_at": string,"file_name": string,"id": string,"mime_type": string,"notes": string | null,"record_date": string | null,"size_bytes": number,"storage_path": string,"tags": (string)[],"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"file_name": string,"id"?: string,"mime_type": string,"notes"?: string | null,"record_date"?: string | null,"size_bytes": number,"storage_path": string,"tags"?: (string)[],"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string,"notes"?: string | null,"record_date"?: string | null,"size_bytes"?: number,"storage_path"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"journals": {
                  Row: {
                    "body": string,"created_at": string,"entry_date": string,"id": string,"kind": string,"mood": number | null,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"entry_date": string,"id"?: string,"kind"?: string,"mood"?: number | null,"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"entry_date"?: string,"id"?: string,"kind"?: string,"mood"?: number | null,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"meal_logs": {
                  Row: {
                    "calories": number | null,"carbs_g": number | null,"created_at": string,"description": string,"fat_g": number | null,"id": string,"is_estimated": boolean,"log_date": string,"logged_at": string,"meal_type": string,"notes": string | null,"protein_g": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calories"?: number | null,"carbs_g"?: number | null,"created_at"?: string,"description": string,"fat_g"?: number | null,"id"?: string,"is_estimated"?: boolean,"log_date": string,"logged_at"?: string,"meal_type": string,"notes"?: string | null,"protein_g"?: number | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "calories"?: number | null,"carbs_g"?: number | null,"created_at"?: string,"description"?: string,"fat_g"?: number | null,"id"?: string,"is_estimated"?: boolean,"log_date"?: string,"logged_at"?: string,"meal_type"?: string,"notes"?: string | null,"protein_g"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"medications": {
                  Row: {
                    "created_at": string,"dosage": string | null,"end_date": string | null,"id": string,"is_active": boolean,"name": string,"notes": string | null,"prescribed_by": string | null,"schedule": string | null,"start_date": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"notes"?: string | null,"prescribed_by"?: string | null,"schedule"?: string | null,"start_date"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"prescribed_by"?: string | null,"schedule"?: string | null,"start_date"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"mood_logs": {
                  Row: {
                    "created_at": string,"energy": number | null,"id": string,"log_date": string,"meditation_minutes": number | null,"mood": number,"notes": string | null,"stress": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"energy"?: number | null,"id"?: string,"log_date": string,"meditation_minutes"?: number | null,"mood": number,"notes"?: string | null,"stress"?: number | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"energy"?: number | null,"id"?: string,"log_date"?: string,"meditation_minutes"?: number | null,"mood"?: number,"notes"?: string | null,"stress"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_preferences": {
                  Row: {
                    "created_at": string,"email_enabled": boolean,"expo_push_token": string | null,"max_per_day": number,"push_enabled": boolean,"quiet_hours_end": string | null,"quiet_hours_start": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email_enabled"?: boolean,"expo_push_token"?: string | null,"max_per_day"?: number,"push_enabled"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email_enabled"?: boolean,"expo_push_token"?: string | null,"max_per_day"?: number,"push_enabled"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "ai_enabled": boolean,"ai_include_health_records": boolean,"ai_include_journal": boolean,"calorie_target": number | null,"carbs_target_g": number | null,"created_at": string,"date_of_birth": string | null,"display_name": string | null,"exercise_target_minutes": number | null,"fat_target_g": number | null,"fitness_goals": (string)[],"height_cm": number | null,"id": string,"onboarding_completed_at": string | null,"protein_target_g": number | null,"score_weights": NonNullable<Json>,"sleep_target_minutes": number | null,"step_target": number | null,"theme": string,"timezone": string,"unit_system": string,"updated_at": string,"water_target_ml": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_enabled"?: boolean,"ai_include_health_records"?: boolean,"ai_include_journal"?: boolean,"calorie_target"?: number | null,"carbs_target_g"?: number | null,"created_at"?: string,"date_of_birth"?: string | null,"display_name"?: string | null,"exercise_target_minutes"?: number | null,"fat_target_g"?: number | null,"fitness_goals"?: (string)[],"height_cm"?: number | null,"id": string,"onboarding_completed_at"?: string | null,"protein_target_g"?: number | null,"score_weights"?: NonNullable<Json>,"sleep_target_minutes"?: number | null,"step_target"?: number | null,"theme"?: string,"timezone"?: string,"unit_system"?: string,"updated_at"?: string,"water_target_ml"?: number | null
                  }
                  Update: {
                    "ai_enabled"?: boolean,"ai_include_health_records"?: boolean,"ai_include_journal"?: boolean,"calorie_target"?: number | null,"carbs_target_g"?: number | null,"created_at"?: string,"date_of_birth"?: string | null,"display_name"?: string | null,"exercise_target_minutes"?: number | null,"fat_target_g"?: number | null,"fitness_goals"?: (string)[],"height_cm"?: number | null,"id"?: string,"onboarding_completed_at"?: string | null,"protein_target_g"?: number | null,"score_weights"?: NonNullable<Json>,"sleep_target_minutes"?: number | null,"step_target"?: number | null,"theme"?: string,"timezone"?: string,"unit_system"?: string,"updated_at"?: string,"water_target_ml"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"reminders": {
                  Row: {
                    "created_at": string,"days_of_week": (number)[],"end_time": string | null,"habit_id": string | null,"id": string,"is_enabled": boolean,"reminder_type": string,"repeat_every_minutes": number | null,"time_of_day": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"days_of_week"?: (number)[],"end_time"?: string | null,"habit_id"?: string | null,"id"?: string,"is_enabled"?: boolean,"reminder_type": string,"repeat_every_minutes"?: number | null,"time_of_day": string,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"days_of_week"?: (number)[],"end_time"?: string | null,"habit_id"?: string | null,"id"?: string,"is_enabled"?: boolean,"reminder_type"?: string,"repeat_every_minutes"?: number | null,"time_of_day"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_habit_id_user_id_fkey"
      columns: ["habit_id","user_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"sleep_logs": {
                  Row: {
                    "bedtime": string,"created_at": string,"duration_minutes": number | null,"external_id": string | null,"id": string,"is_nap": boolean,"notes": string | null,"quality": number | null,"sleep_date": string,"source": string,"updated_at": string,"user_id": string,"wake_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bedtime": string,"created_at"?: string,"duration_minutes"?: never,"external_id"?: string | null,"id"?: string,"is_nap"?: boolean,"notes"?: string | null,"quality"?: number | null,"sleep_date": string,"source"?: string,"updated_at"?: string,"user_id": string,"wake_time": string
                  }
                  Update: {
                    "bedtime"?: string,"created_at"?: string,"duration_minutes"?: never,"external_id"?: string | null,"id"?: string,"is_nap"?: boolean,"notes"?: string | null,"quality"?: number | null,"sleep_date"?: string,"source"?: string,"updated_at"?: string,"user_id"?: string,"wake_time"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_integrations": {
                  Row: {
                    "consent_granted_at": string | null,"created_at": string,"id": string,"last_error": string | null,"last_synced_at": string | null,"provider": string,"scopes": (string)[],"settings": NonNullable<Json>,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_granted_at"?: string | null,"created_at"?: string,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"provider": string,"scopes"?: (string)[],"settings"?: NonNullable<Json>,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "consent_granted_at"?: string | null,"created_at"?: string,"id"?: string,"last_error"?: string | null,"last_synced_at"?: string | null,"provider"?: string,"scopes"?: (string)[],"settings"?: NonNullable<Json>,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"water_logs": {
                  Row: {
                    "amount_ml": number,"created_at": string,"id": string,"log_date": string,"logged_at": string,"source": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_ml": number,"created_at"?: string,"id"?: string,"log_date": string,"logged_at"?: string,"source"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount_ml"?: number,"created_at"?: string,"id"?: string,"log_date"?: string,"logged_at"?: string,"source"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"workout_logs": {
                  Row: {
                    "calories_kcal": number | null,"created_at": string,"distance_m": number | null,"duration_minutes": number,"external_id": string | null,"id": string,"intensity": string | null,"is_estimated": boolean,"log_date": string,"notes": string | null,"source": string,"started_at": string,"updated_at": string,"user_id": string,"workout_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calories_kcal"?: number | null,"created_at"?: string,"distance_m"?: number | null,"duration_minutes": number,"external_id"?: string | null,"id"?: string,"intensity"?: string | null,"is_estimated"?: boolean,"log_date": string,"notes"?: string | null,"source"?: string,"started_at"?: string,"updated_at"?: string,"user_id": string,"workout_type": string
                  }
                  Update: {
                    "calories_kcal"?: number | null,"created_at"?: string,"distance_m"?: number | null,"duration_minutes"?: number,"external_id"?: string | null,"id"?: string,"intensity"?: string | null,"is_estimated"?: boolean,"log_date"?: string,"notes"?: string | null,"source"?: string,"started_at"?: string,"updated_at"?: string,"user_id"?: string,"workout_type"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "daily_metrics":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "calories": number,"day": string,"energy": number,"exercise_minutes": number,"habit_checkins": number,"habit_done_pct": number,"mood": number,"sleep_minutes": number,"steps": number,"stress": number,"water_ml": number,"weight_kg": number
            }[]
                           },
"import_health_connect":
{ Args: { "p_metrics"?: Json,"p_sleep"?: Json,"p_workouts"?: Json }; Returns: Json
                           },
"is_valid_timezone":
{ Args: { "tz": string }; Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
