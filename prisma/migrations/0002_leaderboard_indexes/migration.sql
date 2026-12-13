-- CreateIndex
CREATE INDEX "test_results_created_at_wpm_idx" ON "test_results"("created_at" DESC, "wpm" DESC);

-- CreateIndex
CREATE INDEX "personal_bests_mode_mode_value_best_wpm_updated_at_idx" ON "personal_bests"("mode", "mode_value", "best_wpm" DESC, "updated_at" ASC);
