package com.logitrack.security;

import com.logitrack.entity.User;
import com.logitrack.repository.UserRepository;
import com.logitrack.util.PhoneNumberUtil;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.Set;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String identifier) throws UsernameNotFoundException {
        String trimmed = identifier == null ? "" : identifier.trim();

        User user = userRepository.findByEmailIgnoreCaseAndDeletedAtIsNull(trimmed)
                .or(() -> {
                    Set<String> phoneCandidates = new LinkedHashSet<>();
                    phoneCandidates.add(trimmed);
                    String normalized = PhoneNumberUtil.tryNormalizeIdentifier(trimmed, PhoneNumberUtil.DEFAULT_COUNTRY_CODE);
                    if (normalized != null) {
                        phoneCandidates.add(normalized);
                        phoneCandidates.add(PhoneNumberUtil.toLegacyHyphenatedVariant(normalized));
                    }
                    return userRepository.findFirstByPhoneInAndDeletedAtIsNull(phoneCandidates);
                })
                .orElseThrow(() -> new UsernameNotFoundException("User not found for identifier: " + trimmed));

        return UserPrincipal.fromUser(user);
    }

    @Transactional(readOnly = true)
    public UserPrincipal loadUserById(Long userId) {
        User user = userRepository.findById(userId)
                .filter(u -> u.getDeletedAt() == null)
                .orElseThrow(() -> new UsernameNotFoundException("User not found for ID: " + userId));
        return UserPrincipal.fromUser(user);
    }
}
