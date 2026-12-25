<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            UserSeeder::class,
            ChallengeSeeder::class,
            RealWorldDebuggingChallengeSeeder::class,
            TelemetryTraceSeeder::class,
            SkillEvidenceSeeder::class,
            PanelDataSeeder::class,
        ]);
    }
}
