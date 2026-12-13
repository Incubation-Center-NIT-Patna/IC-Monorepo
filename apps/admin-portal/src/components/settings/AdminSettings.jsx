"use client";

import React, { useEffect, useState, useCallback } from "react";

import EvaluationParameters from "@/components/settings/EvaluationParameters";
import ScoringScale from "@/components/settings/ScoringScale";
import InterviewRoundsSection from "./InterviewRounds/InterviewRoundsSection";
import VisibilityPrivacySettings from "./VisibilityPrivacy/VisibilityPrivacySettings";
import ConfigurationActions from "./ConfigurationActions";
import AddInterviewRoundModal from "./InterviewRounds/AddInterviewRoundModal";
import Toast from "@/components/Common/Toast";
import { ConfirmModal } from "@/components/ui";

import PageHeader from "@/components/Common/PageHeader";
import { Sliders, Save, RefreshCw } from "@/components/icons";

// Constants, Utils, Services
import { createEmptyRound } from "@/utils/settings.utils";
import {
  saveAllSettings as saveSettings,
  resetAllSettings as resetSettings,
  getTeamsAndRounds as fetchTeamsAndRounds,
  getPrivacySettings as fetchPrivacySettingsApi,
  getScoringScale as fetchScoringScaleApi,
  getEvaluationParameters as fetchEvaluationParametersApi,
  createInterviewRound as createRoundApi,
  updateInterviewRound as updateRoundApi,
  deleteInterviewRound as deleteRoundApi,
  saveRoundParameters as saveParametersApi,
} from "@/services/incubation/incubationSettingsService";

export default function IncubationSettingsPanel() {
  const [rounds, setRounds] = useState([]);
  const [settings, setSettings] = useState([]);
  const [evaluationParameters, setEvaluationParameters] = useState([]);
  const [scoringScale, setScoringScale] = useState({
    minScore: 1,
    maxScore: 5,
    shortlistThreshold: 60,
    selectionThreshold: 80,
  });
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [addRound, setAddRound] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "info") => {
    setToast({ message, type });
  };

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedTeams, fetchedPrivacy, fetchedParams, fetchedScale] = await Promise.all([
        fetchTeamsAndRounds(),
        fetchPrivacySettingsApi(),
        fetchEvaluationParametersApi(),
        fetchScoringScaleApi(),
      ]);

      if (fetchedPrivacy && Array.isArray(fetchedPrivacy) && fetchedPrivacy.length > 0) {
        setSettings(fetchedPrivacy);
      }

      if (fetchedScale && typeof fetchedScale === "object") {
        setScoringScale((prev) => ({ ...prev, ...fetchedScale }));
      }

      if (fetchedParams && Array.isArray(fetchedParams) && fetchedParams.length > 0) {
        setEvaluationParameters(
          fetchedParams.map((p) => ({
            id: p.id,
            name: String(p.name ?? p.parameterName ?? p.title ?? "").trim(),
            weight: Number(p.weight ?? p.weighttage ?? 10),
          }))
        );
      }

      if (fetchedTeams && fetchedTeams.length > 0) {
        setTeams(fetchedTeams);
        setSelectedTeamId(fetchedTeams[0].id);

        // Convert backend rounds to UI format if present
        const backendRounds = [];
        fetchedTeams.forEach((team) => {
          if (team.interviewRounds) {
            team.interviewRounds.forEach((r) => {
              backendRounds.push({
                id: r.id,
                title: `${team.name} - ${r.roundName}`,
                duration: r.duration || 15,
                interviewer: "Assigned Evaluator",
                active: r.active,
                teamId: team.id,
              });
            });
          }
        });

        if (backendRounds.length > 0) {
          setRounds(backendRounds);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch settings from API:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleAddRound = () => {
    const round = createEmptyRound();
    setAddRound({ ...round, teamId: selectedTeamId || teams[0]?.id || "" });
    setIsModalOpen(true);
  };

  const handleDeleteRound = async (roundId) => {
    const previousRounds = rounds;
    setRounds((prev) =>
      prev.map((round) =>
        round.id === roundId ? { ...round, active: false } : round
      )
    );

    try {
      await deleteRoundApi(roundId);
      showToast("Interview Round deactivated on server.", "info");
    } catch (err) {
      setRounds(previousRounds);
      showToast(err?.message || "Failed to deactivate interview round.", "error");
    }
  };

  const handleReactivate = async (roundId) => {
    const previousRounds = rounds;
    setRounds((prev) =>
      prev.map((round) =>
        round.id === roundId ? { ...round, active: true } : round
      )
    );

    try {
      await updateRoundApi(roundId, { active: true });
      showToast("Interview Round reactivated on server.", "info");
    } catch (err) {
      setRounds(previousRounds);
      showToast(err?.message || "Failed to reactivate interview round.", "error");
    }
  };

  const handleRoundFormChange = (field, value) => {
    if (field === "duration") value = value.replace(/\D/g, "");

    setAddRound((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setAddRound(null);
  };

  const handleSubmitRound = async (event) => {
    event.preventDefault();

    if (!addRound?.title?.trim())
      return showToast("Round title is required.", "error");
    
    if (!addRound?.interviewer?.trim())
      return showToast("Interviewer name is required.", "error");

    const duration = Number.parseInt(addRound?.duration ?? "", 10);
    if (!Number.isFinite(duration) || duration <= 0)
      return showToast("Please enter a valid duration.", "error");

    const teamId = addRound?.teamId || selectedTeamId;
    if (!teamId) {
      return showToast("Please select a team for this round.", "error");
    }

    const tempId = addRound.id;
    const targetTeam = teams.find((t) => t.id === teamId);
    const teamRoundsCount = rounds.filter((r) => r.teamId === teamId).length;
    const optimisticRound = {
      ...addRound,
      teamId,
      title: targetTeam ? `${targetTeam.name} - ${addRound.title.trim()}` : addRound.title.trim(),
      duration,
      interviewer: addRound.interviewer.trim(),
    };

    setRounds((prev) => [...prev, optimisticRound]);
    setIsModalOpen(false);
    setAddRound(null);

    try {
      const res = await createRoundApi(teamId, {
        roundName: addRound.title.trim(),
        roundNumber: teamRoundsCount + 1,
        duration,
      });
      const created = res?.round;
      if (created?.id) {
        setRounds((prev) =>
          prev.map((r) =>
            r.id === tempId
              ? {
                  id: created.id,
                  title: targetTeam ? `${targetTeam.name} - ${created.roundName}` : created.roundName,
                  duration: created.duration || duration,
                  interviewer: optimisticRound.interviewer,
                  active: created.active ?? true,
                  teamId: created.teamId || teamId,
                }
              : r
          )
        );
      }
      showToast("New Interview Round persisted to server.", "success");
    } catch (err) {
      setRounds((prev) => prev.filter((r) => r.id !== tempId));
      showToast(err?.message || "Failed to create interview round.", "error");
    }
  };

  const handleTogglePrivacy = (settingId) => {
    setSettings((prev) =>
      prev.map((setting) =>
        setting.id === settingId
          ? {
              ...setting,
              enabled: !setting.enabled,
            }
          : setting
      )
    );
  };

  // Save & Reset Handlers
  const handleSave = async () => {
    setIsLoading(true);
    try {
      // Normalize to unified { id, name, weight } shape and keep server IDs
      const validParameters = (evaluationParameters || [])
        .map((p) => ({
          ...(p.id ? { id: p.id } : {}),
          name: String(p.name || "").trim(),
          weight: Math.min(100, Math.max(1, Math.round(Number(p.weight) || 10))),
        }))
        .filter((p) => p.name.length > 0);

      if (validParameters.length > 0) {
        const totalWeight = validParameters.reduce((sum, p) => sum + p.weight, 0);
        if (totalWeight !== 100) {
          showToast(
            `Evaluation parameter weights must sum to 100% (currently ${totalWeight}%).`,
            "error"
          );
          return;
        }
      }

      await saveSettings({
        rounds,
        privacySettings: settings,
        evaluationParameters: validParameters,
        scoringScale,
      });

      if (rounds && rounds.length > 0 && validParameters.length > 0) {
        await Promise.all(
          rounds
            .filter((round) => round.id && !round.id.startsWith("temp-"))
            .map((round) => saveParametersApi(round.id, validParameters))
        );
      }

      showToast("Evaluation parameters & settings saved to database successfully.", "success");
    } catch (err) {
      console.error("Save settings error:", err);
      showToast(err?.message || "Failed to save settings to database.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmReset = async () => {
    setIsResetConfirmOpen(false);
    setIsLoading(true);
    try {
      const defaults = await resetSettings();
      setSettings(defaults.privacySettings);
      setEvaluationParameters(defaults.evaluationParameters);
      setScoringScale(defaults.scoringScale);
      setAddRound(null);
      showToast("Configuration reset to default.", "success");
    } catch (err) {
      showToast(err?.message || "Failed to reset configuration.", "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full text-slate-900 dark:text-slate-100">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="space-y-5">
        {/* Page Header */}
        <PageHeader
          icon={Sliders}
          title="Induction Settings"
          description="Configure evaluation parameters, scoring scales, and interview rounds."
          actionText={isLoading ? "Loading..." : "Save Configuration"}
          actionIcon={isLoading ? RefreshCw : Save}
          onAction={handleSave}
        />

        {/* 2-Column Responsive Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Evaluation Parameters & Scoring Scale */}
          <div className="lg:col-span-6 space-y-5">
            <EvaluationParameters
              parameters={evaluationParameters}
              onParametersChange={setEvaluationParameters}
            />
            <ScoringScale scale={scoringScale} onChange={setScoringScale} />
          </div>

          {/* Right Column: Interview Rounds & Visibility / Privacy Settings */}
          <div className="lg:col-span-6 space-y-5">
            <InterviewRoundsSection
              rounds={rounds}
              onAddRound={handleAddRound}
              onDeleteRound={handleDeleteRound}
              onReactivate={handleReactivate}
            />

            <VisibilityPrivacySettings
              settings={settings}
              onToggle={handleTogglePrivacy}
            />
          </div>
        </div>

        <ConfigurationActions onSave={handleSave} onReset={handleReset} />
      </div>

      {/* Add Round Modal */}
      {addRound && (
        <AddInterviewRoundModal
          isOpen={isModalOpen}
          round={addRound}
          teams={teams}
          onClose={handleCloseModal}
          onChange={handleRoundFormChange}
          onSubmit={handleSubmitRound}
        />
      )}

      <ConfirmModal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmReset}
        title="Reset Configuration"
        message="Are you sure you want to reset all settings to default? This action cannot be undone."
        confirmText="Reset All"
        variant="danger"
      />
    </div>
  );
}
