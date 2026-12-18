import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Pause, Play, X } from 'lucide-react-native';
import { formatCountdown, type PersistedFocusState } from '../lib/focus';
import { HUD, MONO_FONT } from '../lib/theme';

const FOCUS_PRESETS_MIN = [15, 25, 45];

interface Props {
  focusState: PersistedFocusState;
  displayRemainingSec: number;
  onSelectPreset: (minutes: number) => void;
  onStartOrResume: () => void;
  onPause: () => void;
  onFinishEarly: () => void;
  onCancel: () => void;
}

export function FocusBar({
  focusState,
  displayRemainingSec,
  onSelectPreset,
  onStartOrResume,
  onPause,
  onFinishEarly,
  onCancel,
}: Props) {
  const hasStarted =
    focusState.isRunning || focusState.pausedRemainingSec < focusState.durationSec;

  return (
    <View style={styles.focusBar}>
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <View style={[styles.dot, focusState.isRunning && styles.dotActive]} />
          <Text style={styles.title} numberOfLines={1}>
            {focusState.title}
          </Text>
        </View>
        <Text style={styles.timer}>{formatCountdown(displayRemainingSec)}</Text>
      </View>

      {!hasStarted ? (
        <View style={styles.presetRow}>
          {FOCUS_PRESETS_MIN.map((mins) => {
            const selected = focusState.durationSec === mins * 60;
            return (
              <Pressable
                key={mins}
                style={[styles.presetChip, selected && styles.presetChipActive]}
                onPress={() => onSelectPreset(mins)}>
                <Text style={[styles.presetText, selected && styles.presetTextActive]}>
                  {mins}m
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.controls}>
        {focusState.isRunning ? (
          <Pressable style={styles.btnSecondary} onPress={onPause}>
            <Pause size={14} color={HUD.textPrimary} />
            <Text style={styles.btnSecText}>Pause</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.btnEmber} onPress={onStartOrResume}>
            <Play size={14} color="#09090B" />
            <Text style={styles.btnDarkText}>{hasStarted ? 'Resume' : 'Start Focus'}</Text>
          </Pressable>
        )}

        <Pressable style={styles.btnGreen} onPress={onFinishEarly}>
          <Check size={14} color="#09090B" />
          <Text style={styles.btnDarkText}>Finish & Claim XP</Text>
        </Pressable>

        <Pressable style={styles.btnCancel} onPress={onCancel} hitSlop={6}>
          <X size={16} color={HUD.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  focusBar: {
    backgroundColor: HUD.elevated,
    borderBottomWidth: 1,
    borderBottomColor: HUD.emberBorder,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: HUD.textMuted,
  },
  dotActive: {
    backgroundColor: HUD.ember,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  timer: {
    fontFamily: MONO_FONT,
    fontSize: 18,
    fontWeight: '700',
    color: HUD.ember,
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipActive: {
    borderColor: HUD.ember,
    backgroundColor: HUD.emberSoft,
  },
  presetText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: HUD.textSecondary,
    fontWeight: '600',
  },
  presetTextActive: {
    color: HUD.ember,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  btnEmber: {
    backgroundColor: HUD.ember,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnGreen: {
    backgroundColor: HUD.green,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnDarkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  btnSecondary: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.borderHover,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  btnSecText: {
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textPrimary,
  },
  btnCancel: {
    marginLeft: 'auto',
    padding: 4,
  },
});
