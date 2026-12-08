<?php

namespace App\Support\ChirpStack;

/** A ChirpStack call failed. The code is the gRPC status (5 not found, 6 already exists, 7 permission denied, 16 unauthenticated). */
class ChirpStackException extends \RuntimeException
{
    public function friendly(): string
    {
        return match ($this->getCode()) {
            6 => 'ChirpStack already has this ID.',
            7, 16 => 'ChirpStack refused the API key (permission denied). Check the key in Settings › ChirpStack.',
            default => $this->getMessage(),
        };
    }
}
