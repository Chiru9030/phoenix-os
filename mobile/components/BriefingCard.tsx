import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, GitCommit, Play, Square, Volume2 } from 'lucide-react-native';
import { HUD, MONO_FONT } from '../lib/theme';

interface Props {
  narrative: string;
  voiceLoading: boolean;
  voicePlaying: boolean;
  onListen: () => void;
  githubUsername: string;
  syncingGithub: boolean;
  githubStatus: { verified: boolean; text: string } | null;
  onSyncGithub: () => void;
  showConnectGithubHint: boolean;
  onOpenSettings: () => void;
  showRecoveryBanner: boolean;
  onStartRecoveryFocus: () => void;
}

export function BriefingCard({
  narrative,
  voiceLoading,
  voicePlaying,
  onListen,
  githubUsername,
  syncingGithub,
  githubStatus,
  onSyncGithub,
  showConnectGithubHint,
  onOpenSettings,
  showRecoveryBanner,
  onStartRecoveryFocus,
}: Props) {
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.briefingText}>{narrative}</Text>

        <View style={styles.actionRow}>
          <Pressable style={styles.chipBtn} onPress={onListen}>
            {voiceLoading ? (
              <ActivityIndicator size="small" color={HUD.ember} />
            ) : voicePlaying ? (
              <Square size={13} color={HUD.ember} />
            ) : (
              <Volume2 size={14} color={HUD.textPrimary} />
            )}
            <Text style={styles.chipBtnText}>
              {voiceLoading ? 'Loading...' : voicePlaying ? 'Stop' : 'Listen'}
            </Text>
          </Pressable>

          {githubUsername ? (
            <Pressable style={styles.chipBtn} onPress={onSyncGithub}>
              {syncingGithub ? (
                <ActivityIndicator size="small" color={HUD.ember} />
              ) : (
                <GitCommit size={14} color={HUD.textPrimary} />
              )}
              <Text style={styles.chipBtnText}>Sync GitHub</Text>
            </Pressable>
          ) : null}

          {githubStatus ? (
            <View
              style={[
                styles.ghPill,
                githubStatus.verified ? styles.ghPillVerified : styles.ghPillEmpty,
              ]}>
              <Text
                style={[
                  styles.ghStatusText,
                  githubStatus.verified ? styles.textGreen : styles.textSecondary,
                ]}>
                {githubStatus.text}
              </Text>
            </View>
          ) : null}
        </View>

        {showConnectGithubHint ? (
          <Pressable onPress={onOpenSettings}>
            <Text style={styles.connectLink}>
              Connect GitHub in Settings for auto-verified coding XP →
            </Text>
          </Pressable>
        ) : null}
      </View>

      {showRecoveryBanner ? (
        <View style={styles.recoveryBanner}>
          <View style={styles.recoveryHeader}>
            <Flame size={15} color={HUD.ember} />
            <Text style={styles.recoveryTitle}>Momentum Reset</Text>
          </View>
          <Text style={styles.recoveryCopy}>
            Yesterday slipped. Finish 1 quest today to restart your streak—start with a 15-minute
            focus block.
          </Text>
          <Pressable style={styles.recoveryBtn} onPress={onStartRecoveryFocus}>
            <Play size={13} color="#09090B" />
            <Text style={styles.recoveryBtnText}>Start 15m Focus</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  briefingText: {
    fontSize: 14,
    lineHeight: 20,
    color: HUD.textPrimary,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  ghPill: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  ghPillVerified: {
    backgroundColor: HUD.greenSoft,
    borderColor: HUD.greenBorder,
  },
  ghPillEmpty: {
    backgroundColor: HUD.elevated,
    borderColor: HUD.border,
  },
  ghStatusText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  connectLink: {
    fontSize: 12,
    color: HUD.ember,
    fontWeight: '500',
  },
  recoveryBanner: {
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  recoveryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recoveryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: HUD.ember,
  },
  recoveryCopy: {
    fontSize: 13,
    lineHeight: 18,
    color: HUD.textPrimary,
  },
  recoveryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: HUD.ember,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  recoveryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  textGreen: { color: HUD.green },
  textSecondary: { color: HUD.textSecondary },
});
