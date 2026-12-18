CREATE TABLE "habit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'flame' NOT NULL,
	"color" text DEFAULT 'orange' NOT NULL,
	"kind" text DEFAULT 'check' NOT NULL,
	"target" integer DEFAULT 1 NOT NULL,
	"unit" text,
	"schedule_type" text DEFAULT 'daily' NOT NULL,
	"days" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"times_per_week" integer DEFAULT 7 NOT NULL,
	"reminder_time" text,
	"auto_source" text,
	"start_date" date NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"demo" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habit_checkin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"habit_id" uuid NOT NULL,
	"date" date NOT NULL,
	"status" text DEFAULT 'done' NOT NULL,
	"value" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habit_pause" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"habit_id" uuid NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "habit" ADD CONSTRAINT "habit_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_checkin" ADD CONSTRAINT "habit_checkin_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_checkin" ADD CONSTRAINT "habit_checkin_habit_id_habit_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_pause" ADD CONSTRAINT "habit_pause_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_pause" ADD CONSTRAINT "habit_pause_habit_id_habit_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "habit_user" ON "habit" USING btree ("user_id","archived","sort");--> statement-breakpoint
CREATE UNIQUE INDEX "habit_checkin_habit_date" ON "habit_checkin" USING btree ("habit_id","date");--> statement-breakpoint
CREATE INDEX "habit_checkin_user_date" ON "habit_checkin" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "habit_pause_habit" ON "habit_pause" USING btree ("habit_id");