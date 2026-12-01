package com.logitrack.service;

import com.logitrack.entity.VerificationToken;
import com.logitrack.repository.VerificationTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OtpAttemptRecorderService {

    private final VerificationTokenRepository tokenRepository;

    public OtpAttemptRecorderService(VerificationTokenRepository tokenRepository) {
        this.tokenRepository = tokenRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int recordFailedAttempt(Long tokenId, int maxAttempts) {
        VerificationToken token = tokenRepository.findById(tokenId).orElseThrow();
        int updated = token.getAttemptCount() + 1;
        token.setAttemptCount(updated);
        if (updated >= maxAttempts) {
            token.setIsUsed(true);
        }
        tokenRepository.save(token);
        return updated;
    }
}

