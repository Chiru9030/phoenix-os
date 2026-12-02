package com.phoenix.combat;

import com.phoenix.combat.controller.CombatController;
import com.phoenix.combat.model.CombatRequest;
import com.phoenix.combat.model.CombatResult;
import com.phoenix.combat.service.CombatService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(CombatController.class)
@TestPropertySource(properties = {
        "CORS_ALLOWED_ORIGINS=http://localhost:3000,https://phoenix.example.com",
        "COMBAT_ENGINE_TOKEN=test-combat-token-123"
})
class CombatControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CombatService combatService;

    @Test
    void statusEndpointReturnsHealthyMetadata() throws Exception {
        mockMvc.perform(get("/api/v1/combat/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HEALTHY"))
                .andExpect(jsonPath("$.service").value("Phoenix Combat Simulation Engine"));
    }

    @Test
    void simulateEndpointValidatesPayloadAndReturnsCombatResult() throws Exception {
        CombatResult mockResult = new CombatResult(
                85,
                false,
                1.2,
                1.0,
                415,
                false,
                0,
                0,
                List.of("Critical hit!")
        );
        when(combatService.simulateStrike(any(CombatRequest.class))).thenReturn(mockResult);

        String validBody = """
                {
                  "characterName": "Chiru",
                  "characterClass": "Striker",
                  "level": 5,
                  "currentStreak": 4,
                  "questType": "boss_fight",
                  "baseDamage": 50,
                  "tags": ["gym"],
                  "characterStats": {"discipline": 10.0},
                  "bossName": "Entropy Hydra",
                  "bossCurrentHp": 500,
                  "bossMaxHp": 500,
                  "bossDifficulty": "hard"
                }
                """;

        mockMvc.perform(post("/api/v1/combat/simulate")
                        .header("Origin", "https://phoenix.example.com")
                        .header("X-Combat-Token", "test-combat-token-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://phoenix.example.com"))
                .andExpect(jsonPath("$.damageDealt").value(85))
                .andExpect(jsonPath("$.bossRemainingHp").value(415));

        // Disallowed origin MUST be rejected
        mockMvc.perform(post("/api/v1/combat/simulate")
                        .header("Origin", "https://evil.example.com")
                        .header("X-Combat-Token", "test-combat-token-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isForbidden());
    }

    @Test
    void simulateEndpointRejectsMissingOrWrongCombatToken() throws Exception {
        mockMvc.perform(post("/api/v1/combat/simulate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/combat/simulate")
                        .header("X-Combat-Token", "wrong-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void simulateEndpointRejectsMissingRequiredFieldsWith400() throws Exception {
        mockMvc.perform(post("/api/v1/combat/simulate")
                        .header("X-Combat-Token", "test-combat-token-123")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }
}
