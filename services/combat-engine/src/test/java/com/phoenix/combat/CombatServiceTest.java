package com.phoenix.combat;

import com.phoenix.combat.model.CombatRequest;
import com.phoenix.combat.model.CombatResult;
import com.phoenix.combat.service.CombatService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class CombatServiceTest {

    private final CombatService service = new CombatService();

    @Test
    void strikerClassAndBossFightApplyExpectedMultipliersAndCapStreak() {
        CombatRequest req = new CombatRequest(
                "Chiru",
                "Striker",
                5,
                25, // caps at 0.45 -> 1.45x
                "boss_fight", // 2.5x
                40,
                List.of("boss"),
                Map.of("discipline", 0.0),
                "Entropy Hydra",
                500,
                500,
                "hard"
        );

        CombatResult res = service.simulateStrike(req);
        assertEquals(1.45, res.streakMultiplier(), 1e-6);
        assertEquals(1.20, res.classAffinityMultiplier(), 1e-6);
        assertTrue(res.damageDealt() >= 120);
        assertFalse(res.isDefeated());
        assertEquals(500 - res.damageDealt(), res.bossRemainingHp());
        assertEquals(0, res.bonusXpAwarded());
        assertFalse(res.combatLogEvents().isEmpty());
    }

    @Test
    void lethalHitMarksVictoryAndGrantsBonusRewards() {
        CombatRequest req = new CombatRequest(
                "Nova",
                "Artificer",
                8,
                3,
                "main",
                100,
                List.of("focus"),
                Map.of("discipline", 15.0),
                "Bug Swarm",
                20,
                200,
                "normal"
        );

        CombatResult res = service.simulateStrike(req);
        assertTrue(res.isDefeated());
        assertEquals(0, res.bossRemainingHp());
        assertEquals(250, res.bonusXpAwarded());
        assertEquals(120, res.bonusGoldAwarded());
    }
}
